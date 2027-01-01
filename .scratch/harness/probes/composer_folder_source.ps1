# 진단·회귀 확인 전용(harness 티켓 open-session-folder-read, 대기열 open-session-folder-path-not-read). 보내지 않는다.
# 표지 글이 든 새 세션 화면을 딥링크로 열고, tools/open_session.ps1 의 실제 함수가 그 화면에서 폴더를 읽는지 시간 순으로 찍는다.
#   -Reader text: 입력창 묶음의 Text 만 읽는 옛 길(Read-ShownFolderTexts). 앱 7.37095.0 에서 이 오류를 낸 길이다.
#   -Reader full: 고친 길(Read-ShownFolders). 묶음의 Text 가 비면 폴더 버튼 메뉴의 폴더 하위 메뉴에서 읽는다.
# 끝에 창 전체에서 드라이브 경로(`X:\`)나 폴더 이름이 이름·도움말·값에 든 요소를 찾아(메뉴가 닫힌 상태) 경로가 접근성 트리의
# 어디에 있는지 찍고, 환경 버튼의 속성을 찍는다. -OpenEnvMenu 면 메뉴를 펼쳐 항목의 이름을 찍는다(고르지 않고 접는다).
# 읽은 뒤 메뉴가 닫혔는지(`menu-closed=`), 입력창의 표지가 그대로인지(`box-intact=`)도 찍는다. 끝에 표지를 값으로 지운다.
# 측정의 표지: app= 줄(앱 판), draft= 줄(표지 입력창을 찾았다), group= 줄(입력창에서 올라가 `모델:` 버튼이 든 묶음을 찾았다)이다.
# 셋 중 하나가 없거나 읽는 도중 예외가 난 회차가 있으면 측정이 아니고 1로 끝난다. 묶음을 못 찾아도 옛 읽기는 빈 값을 돌려줘
# 묶음에 글이 없다는 `unread` 와 구별되지 않으므로 group= 이 이 둘을 가른다. 고친 길은 route= 줄이 글(text)로 읽었는지 메뉴(menu)로
# 읽었는지 찍는다. 앱 7.37095.0 의 고친 회차는 menu 여야 한다(text 이면 이 오류의 상황이 아니었다).
# 종료 코드: 측정 아님이면 1, 아니면 -Expect(기본 same)와 마지막 판정이 같을 때 0, 다르면 2. 판정은 같다(same)·다른 폴더(other)·읽지 못했다(unread)다.
#   양성 대조: -Reader full -Folder <이 화면의 폴더와 마지막 토막만 같은 다른 경로> -Expect other 가 0 이어야 한다. 낮춘 확인
#   (마지막 토막만 견주는 읽기)이라면 이 회차가 same 이 되어 2 로 끝난다.
# 쓰는 법(앱의 마지막 폴더가 C:\project\agent 일 때):
#   pwsh -NoProfile -File .scratch/harness/probes/composer_folder_source.ps1 -Folder C:\project\agent -Reader text -Expect unread
#   pwsh -NoProfile -File .scratch/harness/probes/composer_folder_source.ps1 -Folder C:\project\agent -Reader full
#   pwsh -NoProfile -File .scratch/harness/probes/composer_folder_source.ps1 -Folder D:\other\agent -Reader full -Expect other
# 앞 회차의 composer_folder.ps1 과 달리 묶음 안만이 아니라 창 전체를 보고 시간에 따라 되풀이해 읽는다.
# 아직 사람이 열어 둔 새 세션 화면이 있으면 같이 쓰이지 않게 다른 열기가 돌지 않을 때 돌린다(잠금은 모른다).
param(
    [Parameter(Mandatory)] [string] $Folder,
    [ValidateSet('text', 'full')] [string] $Reader = 'full',
    [ValidateSet('same', 'other', 'unread')] [string] $Expect = 'same',
    [int] $Seconds = 8,
    [switch] $OpenEnvMenu
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class FolderSourceWake { [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f); }'
$Auto = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$Types = [System.Windows.Automation.ControlType]
$True_ = [System.Windows.Automation.Condition]::TrueCondition
$Walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$TimeoutSec = 30
$script:HungCalls = 0

# 실제 함수를 스크립트에서 떼어 온다(tests/tools/test_open_session.py 와 같은 길). 스크립트 전체를 돌리면 딥링크를 쏜다.
$repoScript = Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))) 'tools\open_session.ps1'
$ast = [System.Management.Automation.Language.Parser]::ParseFile($repoScript, [ref]$null, [ref]$null)
$names = 'Normalize-Slash', 'Test-Needle', 'Get-EditValue', 'Find-PromptBox', 'Find-ComposerButton', 'Select-ShownFolders', 'Read-ShownFolderTexts', 'Get-FolderMismatch', 'Wait-For', 'Invoke-PatternTimed', 'Get-ExpandState', 'Test-Expanded'
if ($Reader -eq 'full') { $names += 'Select-CheckedFolderPaths', 'Find-FolderByName', 'New-FolderMenuItem', 'Read-FolderMenuItems', 'Close-ButtonMenu', 'Use-FolderMenu', 'Read-ShownFoldersFromMenu', 'Read-ShownFolders' }
# 폴더 버튼의 이름이 `환경:` 이나 `폴더:` 라서 찾는 함수가 바뀌었다(harness 티켓 open-session-env-menu-and-button).
$names += 'Test-FolderButtonName', 'Find-ComposerFolderButton', 'Test-ClaudeWindow', 'Get-ClaudeWindow'
foreach ($name in $names) {
    $fn = $ast.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name }, $true)
    if (-not $fn) { throw "$name 가 $repoScript 에 없다" }
    Invoke-Expression $fn.Extent.Text
}

$win = Get-ClaudeWindow
$app = Get-Process -Id $win.Current.ProcessId
"app=$($app.Path) file=$($app.MainModule.FileVersionInfo.FileVersion) reader=$Reader"
"wake=$([FolderSourceWake]::SetThreadExecutionState(0x3))"
Start-Sleep -Seconds 2
$marker = "folder-source-$(Get-Date -Format HHmmssfff)"
$t0 = Get-Date
Start-Process ('claude://code/new?q=' + [uri]::EscapeDataString($marker))
$box = $null
while (-not $box -and ((Get-Date) - $t0).TotalSeconds -lt 20) {
    Start-Sleep -Milliseconds 250
    $box = Find-PromptBox $win $marker
}
if (-not $box) { '측정 아님: 표지가 든 입력창을 찾지 못했다'; exit 1 }
"draft=$marker after=$([Math]::Round(((Get-Date) - $t0).TotalSeconds, 2))s"
$group = Find-ComposerButton $box '모델:'
if (-not $group) { '측정 아님: 입력창 묶음(모델: 버튼이 든 조상)을 찾지 못했다'; exit 1 }
"group=found model-button=$($group.Current.Name -replace '\s+', ' ')"

$state = 'unread'
$errors = 0
$rounds = 0
$attempts = if ($Reader -eq 'text') { $Seconds * 2 } else { 3 }
if ($attempts -lt 1) { "측정 아님: 읽기 회차가 없다(-Seconds $Seconds). 읽지 않고 얻은 unread 는 이 오류의 재현이 아니다"; exit 1 }
if ($Reader -eq 'full') {
    # 실제로 메뉴 읽기를 불렀는지 센다. 앞서 글을 따로 읽어 길을 추정하지 않는다(글이 늦게 나타나면 추정이 어긋난다).
    $script:MenuCalls = 0
    $menuReader = ${function:Read-ShownFoldersFromMenu}
    function Read-ShownFoldersFromMenu($win, $box) { $script:MenuCalls++; & $menuReader $win $box }
}
for ($i = 0; $i -lt $attempts; $i++) {
    $note = ''
    $route = 'text'
    $rounds++
    try {
        if ($Reader -eq 'text') {
            $shown = @(Read-ShownFolderTexts $box)
        } else {
            $before = $script:MenuCalls
            $shown = @(Read-ShownFolders $win $box)
            if ($script:MenuCalls -gt $before) { $route = 'menu' }
        }
    } catch { $shown = @(); $errors++; $note = " error=$($_.Exception.Message)"; if ($Reader -eq 'full' -and $script:MenuCalls -gt $before) { $route = 'menu' } }
    $mismatch = Get-FolderMismatch $shown $Folder
    $state = if (-not $mismatch) { 'same' } elseif ($shown.Count -eq 0) { 'unread' } else { 'other' }
    "t=$([Math]::Round(((Get-Date) - $t0).TotalSeconds, 2))s route=$route read=[$($shown -join '|')] verdict=$state$note"
    if ($state -ne 'unread' -and -not $note) { break }
    Start-Sleep -Milliseconds 500
}
if ($errors -gt 0) { "측정 아님: 읽는 도중 예외가 난 회차가 $errors 번이다. 예외로 끝난 회차의 unread 는 이 오류의 재현이 아니다" }

# 읽은 뒤 메뉴가 닫혔는지와 입력창의 표지가 그대로인지
$button = Find-ComposerFolderButton $box
$tMenu = Get-Date
do {
    $folderMenus = @($win.FindAll($Scope::Descendants, (New-Object System.Windows.Automation.AndCondition(
        (New-Object System.Windows.Automation.PropertyCondition($Auto::ControlTypeProperty, $Types::Menu)),
        (New-Object System.Windows.Automation.PropertyCondition($Auto::NameProperty, '폴더'))))))
    if ($folderMenus.Count -gt 0) { Start-Sleep -Milliseconds 200 }
} while ($folderMenus.Count -gt 0 -and ((Get-Date) - $tMenu).TotalSeconds -lt 3)
"menu-closed=$(-not (Test-Expanded $button) -and $folderMenus.Count -eq 0) button-expanded=$(Test-Expanded $button) folder-menus=$($folderMenus.Count) waited=$([Math]::Round(((Get-Date) - $tMenu).TotalSeconds, 2))s"
"box-intact=$(Test-Needle (Get-EditValue $box) $marker.Substring(0, 20))"

# 창 전체에서 경로가 보이는 자리(메뉴가 닫힌 상태). 이름·도움말·값·ItemStatus·AutomationId 어디든 본다.
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$leaf = @($Folder.Replace('/', '\').TrimEnd('\') -split '\\')[-1]
$hits = 0
foreach ($el in @($win.FindAll($Scope::Descendants, $True_))) {
    try {
        $c = $el.Current
        $val = Get-EditValue $el
        $all = "$($c.Name)`t$($c.HelpText)`t$val`t$($c.ItemStatus)`t$($c.AutomationId)"
        if ($all -match '[A-Za-z]:\\' -or $all -match "\\$leaf(\\|`t|$)") {
            $hits++
            $up = @(); $n = $el
            for ($k = 0; $k -lt 3 -and $n; $k++) { $n = $walker.GetParent($n); if ($n) { $up += "$($n.Current.ControlType.ProgrammaticName -replace 'ControlType\.', '')" } }
            "wide-hit|$($c.ControlType.ProgrammaticName -replace 'ControlType\.', '')|name=$($c.Name)|help=$($c.HelpText)|value=$val|status=$($c.ItemStatus)|id=$($c.AutomationId)|up=$($up -join '>')"
        }
    } catch { }
}
"wide-hits=$hits"

if ($button) {
    $c = $button.Current
    "env-button|name=$($c.Name)|help=$($c.HelpText)|id=$($c.AutomationId)|class=$($c.ClassName)|patterns=$(($button.GetSupportedPatterns() | ForEach-Object { $_.ProgrammaticName }) -join ',')"
    if ($OpenEnvMenu) {
        $button.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand()
        Start-Sleep -Milliseconds 1500
        $radioCond = New-Object System.Windows.Automation.PropertyCondition($Auto::ControlTypeProperty, $Types::RadioButton)
        foreach ($r in @($win.FindAll($Scope::Descendants, $radioCond))) { try { "env-menu-radio|$($r.Current.Name)" } catch { } }
        $button.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse()
    }
} else { 'env-button=없음' }

try { $box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue(''); Start-Sleep -Milliseconds 300 } catch { "clear=실패 $($_.Exception.Message)" }
"box-after=[$(Get-EditValue $box)]"
"verdict=$state expect=$Expect errors=$errors rounds=$rounds"
$code = if ($errors -gt 0) { 1 } elseif ($state -eq $Expect) { 0 } else { 2 }
# 시간을 넘긴 호출이 스레드를 남겼으면 일반 exit 는 그 스레드가 끝나길 기다린다. 출력을 마친 뒤 프로세스를 바로 끝낸다(.claude/rules/tools.md).
if ($script:HungCalls -gt 0) { "hung-calls=$($script:HungCalls)"; [Environment]::Exit($code) }
exit $code
