# 진단·회귀 확인 전용(harness 티켓 open-session-env-menu-and-button). 아무것도 보내지 않는다.
# 표지 글이 든 새 세션 화면을 딥링크로 열고, -Script 로 준 open_session.ps1 의 함수를 AST 로 떼어 와 그 화면에 그대로 부른다.
# 그래서 고치기 전 판(`git show 46c6f9db:tools/open_session.ps1` 을 스크래치패드에 받은 것)과 고친 판을 같은 상황에 대 볼 수 있다.
#   -Step look: 입력창 묶음의 `환경:`·`폴더:`·`모델:` 버튼과 창 전체의 `환경:` 버튼 수를 찍고, 묶음의 폴더 버튼을 펼쳐 `폴더` 하위
#       메뉴의 항목(도움말, 상태)을 찍은 뒤 접는다. 고르지 않는다. 버튼과 메뉴를 찾는 데 -Script 의 판정 함수를 쓰지 않는다.
#   -Step fix -Folder <경로>: -Script 의 `Read-ShownFolders` 로 읽고, -Folder 와 다르면 `Repair-ShownFolder` 를 부른다. 앱의 마지막 폴더가
#       바뀐다. 되돌리는 것은 부른 사람의 몫이다(원래 폴더를 -Folder 로 다시 부른다).
# 측정의 표지: draft= 줄(표지 입력창을 찾았다)과 group= 줄(입력창에서 올라가 `모델:` 버튼이 든 묶음을 찾았다)이다. look 은 items= 줄
# (하위 메뉴를 읽었다)까지 있어야 측정이다. 하나라도 없으면 `측정 아님` 을 찍고 1로 끝난다. fix 는 화면이 이미 -Folder 여도 고를
# 상황이 없어 `측정 아님` 이다. fix 의 read-error=·fix-error= 는 그 글에 -Expect 로 준 글이 들 때만 잰 결과이고(고치기 전 판의
# 오류를 다시 내는 것이 그 회차의 목적이다) 종료 코드는 2 다. -Expect 가 없거나 다른 오류면 `측정 아님` 이고 1, 오류가 없으면 0 이다.
# `send` 와 같은 잠금을 잡고 돈다(다른 열기가 새 세션 화면을 덮지 않게). 끝에 표지를 값으로 지운다.
# 쓰는 법: pwsh -NoProfile -File .scratch/harness/probes/composer_folder_toggle.ps1 -Step look
#          pwsh -NoProfile -File .scratch/harness/probes/composer_folder_toggle.ps1 -Step fix -Folder C:\project\agent [-Script <경로>] [-Expect <오류 글>]
param(
    [Parameter(Mandatory)] [ValidateSet('look', 'fix')] [string] $Step,
    [string] $Folder,
    [string] $Script,
    [string] $Expect
)
$ErrorActionPreference = 'Stop'
if ($Step -eq 'fix' -and -not $Folder) { throw 'fix 에는 -Folder 가 필요하다.' }
if (-not $Script) { $Script = Join-Path $PSScriptRoot '..\..\..\tools\open_session.ps1' }
$Script = (Resolve-Path -LiteralPath $Script).Path
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$Auto = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$Types = [System.Windows.Automation.ControlType]
$Walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$TimeoutSec = 20
$script:HungCalls = 0
$ast = [System.Management.Automation.Language.Parser]::ParseFile($Script, [ref]$null, [ref]$null)
foreach ($found in $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $false)) {
    . ([scriptblock]::Create($found.Extent.Text))
}

function Get-Of($root, $type) {
    $cond = New-Object System.Windows.Automation.PropertyCondition($Auto::ControlTypeProperty, $type)
    return @($root.FindAll($Scope::Descendants, $cond))
}

function Get-Group($box) {
    $node = $box
    for ($i = 0; $i -lt 20 -and $node; $i++) {
        $node = $Walker.GetParent($node)
        if (-not $node) { break }
        if (@(Get-Of $node $Types::Button | Where-Object { try { $_.Current.Name.StartsWith('모델:') } catch { $false } }).Count -gt 0) { return $node }
    }
    return $null
}

function Get-GroupButtons($group) {
    return @(Get-Of $group $Types::Button | Where-Object { try { $_.Current.Name -cmatch '^(환경|폴더|모델):' } catch { $false } })
}

function Show-Screen($win, $box, [string] $label) {
    $group = Get-Group $box
    if (-not $group) { "$label group=없음"; return }
    "$label group=found buttons=$(@(Get-GroupButtons $group | ForEach-Object { "[$($_.Current.Name)]" }) -join ' ')"
    $all = @(Get-Of $win $Types::Button | Where-Object { try { $_.Current.Name.StartsWith('환경:') } catch { $false } })
    "$label window-env-buttons=$($all.Count)"
}

function Invoke-Look($win, $box) {
    $group = Get-Group $box
    $button = @(Get-GroupButtons $group | Where-Object { $_.Current.Name -cmatch '^(환경|폴더):' })
    if ($button.Count -ne 1) { '측정 아님: 묶음의 폴더 버튼이 하나가 아니다'; $script:Code = 1; return }
    $button = $button[0]
    "expand-button=$(Invoke-PatternTimed $button 'expand')"
    try {
        $item = Wait-For { Find-ByName $win @('폴더') $Types::MenuItem } "'폴더' 항목" 5
        # 첫 메뉴의 항목(환경 이름이 든 것을 포함한다). 이름만 찍는다.
        foreach ($type in $Types::MenuItem, $Types::RadioButton) {
            foreach ($one in @(Get-Of $win $type)) { try { "top $($type.ProgrammaticName -replace 'ControlType\.', '') [$($one.Current.Name)]" } catch { } }
        }
        "expand-folder=$(Invoke-PatternTimed $item 'expand')"
        $menu = Wait-For {
            $m = Find-ByName $win @('폴더') $Types::Menu
            if ($m -and @(Get-Of $m $Types::CheckBox | Where-Object { $_.Current.HelpText }).Count -gt 0) { $m }
        } "'폴더' 하위 메뉴의 항목" 5
        $items = @(Get-Of $menu $Types::CheckBox)
        foreach ($i in $items) {
            $state = try { "$($i.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState)" } catch { '?' }
            "item state=$state help=[$($i.Current.HelpText)] name=[$($i.Current.Name)]"
        }
        "items=$($items.Count)"
    } finally {
        if ((Get-ExpandState $button) -eq 'Expanded') { "collapse=$(Invoke-PatternTimed $button 'collapse')" }
        Start-Sleep -Milliseconds 800
    }
}

function Invoke-Fix($win, $box, [string] $marker) {
    $errors = @()
    try {
        $shown = @(Read-ShownFolders $win $box)
        "read=$($shown -join '|')"
    } catch { "read-error=$($_.Exception.Message)"; $errors += $_.Exception.Message; $shown = @() }
    # 고치기 전 판의 `send` 는 읽지 못하면 고르지 않는다. 고르는 함수의 오류도 함께 보려고 읽기에 실패해도 부른다.
    if ($shown.Count -gt 0 -and -not (Get-FolderMismatch $shown $Folder)) { "측정 아님: 화면이 이미 '$Folder' 라 고를 상황이 없다"; $script:Code = 1; return }
    try {
        $fixed = Repair-ShownFolder $win $box $marker $Folder
        "fixed=$($fixed.Shown -join '|')"
    } catch { "fix-error=$($_.Exception.Message)"; $errors += $_.Exception.Message }
    if ($errors.Count -eq 0) { return }
    if ($Expect -and @($errors | Where-Object { $_.Contains($Expect) }).Count -gt 0) { $script:Code = 2 }
    else { '측정 아님: -Expect 로 기대한 오류가 아니다'; $script:Code = 1 }
}

function Invoke-Probe {
    $win = Get-ClaudeWindow
    "script=$Script"
    "app=$((Get-Process -Id $win.Current.ProcessId).MainModule.FileVersionInfo.FileVersion)"
    $marker = "folder-toggle-probe-$(Get-Date -Format HHmmssfff)"
    Start-Process ('claude://code/new?q=' + [uri]::EscapeDataString($marker))
    $box = Wait-For { Find-PromptBox $win $marker } '표지가 든 입력창' 20
    "draft=$marker at=$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    try {
        Start-Sleep -Milliseconds 1500
        if (-not (Get-Group $box)) { '측정 아님: 모델 버튼이 든 입력창 묶음을 찾지 못했다'; $script:Code = 1; return }
        Show-Screen $win $box 'before'
        if ($Step -eq 'look') { Invoke-Look $win $box }
        else {
            Invoke-Fix $win $box $marker
            $again = Find-PromptBox $win $marker
            if ($again) { Show-Screen $win $again 'after' } else { 'after=표지 입력창이 없다' }
        }
    } finally {
        $last = Find-PromptBox $win $marker
        if ($last) { try { $last.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue(''); 'cleared=True' } catch { "cleared=실패 $($_.Exception.Message)" } }
    }
}

$script:Code = 0
# 스크립트의 Wake-Display 는 스크립트 본문의 Add-Type 에 기대 함수만 떼어 와서는 돌지 않는다. 같은 호출을 여기서 한 번 한다
# (ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED).
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class FolderToggleWake { [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f); }'
"wake=$([FolderToggleWake]::SetThreadExecutionState(0x3))"
try { Invoke-SendLocked 'Global\agent-os-open-session' 60 { Invoke-Probe } }
catch { "측정 아님: $($_.Exception.Message)"; $script:Code = 1 }
"exit=$($script:Code) hung=$($script:HungCalls)"
if ($script:HungCalls -gt 0) { [Environment]::Exit($script:Code) }
exit $script:Code
