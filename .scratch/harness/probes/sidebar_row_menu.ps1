# 진단 전용(harness 티켓 open-session-finds-renamed-sidebar-rows·open-session-skips-pr-rows). 사이드바에서 제목이 -Title 인 세션의 행과 옵션 버튼이 접근성 트리에
# 어떤 종류와 이름으로 있는지 찍는다. -Open 이면 그 옵션 버튼의 메뉴를 펼쳐 새로 생긴 항목을 찍고, 이름이 -Submenu 인 항목의 하위
# 메뉴도 열어 찍은 뒤 접는다. 아무 항목도 고르지 않는다. 창의 모든 옵션 버튼마다 둘레의 링크와 그 주소, 이름이 있는 조상을 찍고,
# 이름이 `사이드바` 인 요소마다 든 옵션 버튼의 수(sidebars=)를 찍는다.
# 메뉴는 펼치기 패턴으로 연다(tools/open_session.ps1 의 Invoke-PatternTimed, 8초 제한). 하위 메뉴가 펼치기 패턴으로 열리지 않으면 항목에
# 포커스를 준 뒤 → 키를 PostMessage 로 Claude 창 핸들에 넣는다. 앞에 있는 창으로 가는 키(SendKeys)는 쓰지 않는다.
# 측정의 표지: app= 줄(앱 판)과 option-button= 줄(제목이 맞고 그 세션의 링크가 둘레에 있는 옵션 버튼을 찾았다. 제목 줄의 것은 뺀다).
# -Open 이면 menu-items= 와 submenu-items= 도 1 이상이어야 메뉴와 하위 메뉴가 열린 회차다. 새로 생긴 메뉴 항목만 센 수다. 새로 생긴 요소
# 전체(menu-new=, submenu-new=)는 도는 세션의 출력이 화면을 바꿔도 늘어 표지로 쓰지 않는다. 하나라도 없으면 메뉴를 접은 뒤 `측정 아님` 을
# 찍고 1 로 끝난다. state-before·state-open·state-after 는 옵션 버튼의 펼침 상태다.
# 쓰는 법:
#   pwsh -NoProfile -File .scratch/harness/probes/sidebar_row_menu.ps1 -Title <세션 제목>
#   pwsh -NoProfile -File .scratch/harness/probes/sidebar_row_menu.ps1 -Title <세션 제목> -Open [-Submenu <항목 이름>]
param([Parameter(Mandatory)] [string] $Title, [switch] $Open, [string] $Submenu = '다음에서 열기')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class RowProbe {
    [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [StructLayout(LayoutKind.Sequential)] public struct Point { public int X; public int Y; }
    [DllImport("user32.dll")] static extern bool GetPhysicalCursorPos(out Point p);
    public static int[] Cursor() { Point p; return GetPhysicalCursorPos(out p) ? new int[] { p.X, p.Y } : null; }
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
}
'@
$Auto = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]
$Types = [System.Windows.Automation.ControlType]
$True_ = [System.Windows.Automation.Condition]::TrueCondition
$script:HungCalls = 0
# 시간을 넘겨 남긴 잡이 있을 때 오류가 나면 문구를 내고 바로 끝낸다. 그냥 던지면 pwsh 가 그 잡이 끝날 때까지 기다린다
# (.claude/rules/tools.md 의 스레드 잡 항목). 남긴 잡이 없으면 오류를 그대로 던진다.
trap {
    if ($script:HungCalls -gt 0) {
        [Console]::Error.WriteLine("$($_.Exception.Message) (멈춘 접근성 호출 $script:HungCalls 개가 남아 프로세스를 끝낸다)")
        [Environment]::Exit(1)
    }
    break
}

# 실제 함수를 스크립트에서 떼어 온다. 스크립트 전체를 돌리면 동작이 시작된다.
$repoScript = Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))) 'tools\open_session.ps1'
$ast = [System.Management.Automation.Language.Parser]::ParseFile($repoScript, [ref]$null, [ref]$null)
foreach ($name in 'Test-ClaudeWindow', 'Get-ClaudeWindow', 'Invoke-PatternTimed', 'Get-ExpandState') {
    $fn = $ast.Find({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq $name }, $true)
    if (-not $fn) { throw "$name 가 $repoScript 에 없다" }
    Invoke-Expression $fn.Extent.Text
}

function Stop-Unmeasured([string] $why) { "측정 아님: $why"; [Environment]::Exit(1) }
function Show-Patterns($el) { ($el.GetSupportedPatterns() | ForEach-Object { $_.ProgrammaticName -replace 'PatternIdentifiers.Pattern', '' }) -join ',' }
function Show-Element($el) {
    $c = $el.Current
    "$($c.ControlType.ProgrammaticName -replace 'ControlType\.', '')|$($c.Name)|help=$($c.HelpText)|offscreen=$($c.IsOffscreen)|patterns=$(Show-Patterns $el)"
}
# 링크가 가리키는 주소. 값 패턴이 없으면 `없음` 이다.
function Show-Value($el) {
    try { $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { '없음' }
}
# 창까지 올라가며 만나는 조상 가운데 이름이나 자동화 ID 가 있는 것(가까운 순). 지역화된 종류를 함께 찍는다.
function Show-Ancestors($el) {
    $names = @()
    $node = $walker.GetParent($el)
    for ($up = 1; $up -le 60 -and $node; $up++) {
        $c = $node.Current
        if ($c.Name -or $c.AutomationId) { $names += "$up/$($c.LocalizedControlType)/$($c.Name)#$($c.AutomationId)" }
        $node = $walker.GetParent($node)
    }
    return $names -join ' < '
}
function Show-State($el) { try { Get-ExpandState $el } catch { "읽지 못함($($_.Exception.Message))" } }
function Get-Snapshot {
    $map = @{}
    foreach ($el in @($win.FindAll($Scope::Descendants, $True_))) { try { $map[($el.GetRuntimeId() -join '.')] = $el } catch {} }
    return $map
}
function Get-NewElements($before) {
    $after = Get-Snapshot
    return @($after.Keys | Where-Object { -not $before.ContainsKey($_) } | ForEach-Object { $after[$_] })
}
function Select-MenuItem($elements) {
    return @($elements | Where-Object { try { $_.Current.ControlType -eq $Types::MenuItem } catch { $false } })
}

"wake=$([RowProbe]::SetThreadExecutionState(0x3))"
$win = Get-ClaudeWindow
$main = Get-Process -Id $win.Current.ProcessId
"app=$($main.MainModule.FileVersionInfo.FileVersion)"

$named = @()
$options = @()
foreach ($el in @($win.FindAll($Scope::Descendants, $True_))) {
    try { $name = $el.Current.Name; $type = $el.Current.ControlType } catch { continue }
    if (-not $name) { continue }
    if ($type -eq $Types::Button -and $name -match ' 추가 옵션$|에 대한 더 많은 옵션$|^More options for ') { $options += $el }
    if ($name.Contains($Title)) { $named += $el }
}
"option-buttons=$($options.Count) 끝말별: $(($options | Group-Object { $_.Current.Name -replace '^.*(추가 옵션|에 대한 더 많은 옵션)$', '$1' } | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ', ')"
'--- 이름에 제목이 든 요소 ---'
foreach ($el in $named) { try { "  $(Show-Element $el)" } catch {} }

# 행마다 옵션 버튼에서 몇 단 위의 묶음이 그 세션의 링크를 바로 아래에 두는지. 링크의 이름은 그 버튼의 제목이거나 제목 뒤에 공백이 온
# 것이어야 한다. 다섯 단 안에 없으면 `없음` 이다. 화면에 보이는지, 마우스가 그 행(링크를 바로 아래에 둔 묶음)에 올라가 있는지, 링크의
# 이름을 함께 찍어 거리가 갈리는 까닭을 볼 수 있게 한다.
$cursor = [RowProbe]::Cursor()
"cursor=$($cursor -join ',')"
$linked = @()
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$linkCond = New-Object System.Windows.Automation.PropertyCondition($Auto::ControlTypeProperty, $Types::Hyperlink)
$distances = @()
$rowTitles = @()
'--- 옵션 버튼마다 링크까지의 거리 ---'
foreach ($el in $options) {
    try {
        $rowTitle = $el.Current.Name -replace ' 추가 옵션$', ''
        $rowTitles += $rowTitle
        $found = $null
        $node = $el
        for ($up = 1; $up -le 5 -and -not $found; $up++) {
            $node = $walker.GetParent($node)
            if (-not $node) { break }
            $found = $node.FindAll($Scope::Children, $linkCond) | Where-Object { $_.Current.Name -ceq $rowTitle -or $_.Current.Name.StartsWith("$rowTitle ", [StringComparison]::Ordinal) } | Select-Object -First 1
        }
        $distance = if ($found) { [string]($up - 1) } else { '없음' }
        $distances += $distance
        if ($found) { $linked += $el }
        $hover = if ($found -and $cursor) { $node.Current.BoundingRectangle.Contains($cursor[0], $cursor[1]) } else { '-' }
        "  거리=$distance 마우스=$hover offscreen=$($el.Current.IsOffscreen) [$rowTitle] 링크 [$(if ($found) { $found.Current.Name })]"
        if ($found) { "    주소=$(Show-Value $found)" }
        "    조상=$(Show-Ancestors $el)"
    } catch { $distances += '읽지 못함'; "  읽지 못한 행: $($_.Exception.Message)" }
}
"distances: $(($distances | Group-Object | Sort-Object Name | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ', ')"
"제목이 둘 이상인 것: $((@($rowTitles | Group-Object | Where-Object Count -gt 1 | ForEach-Object { "$($_.Name)=$($_.Count)" })) -join ', ')"

# 이름이 `사이드바` 인 요소마다 종류와 그 안의 옵션 버튼 수(창에 있는 차례). tools/open_session.ps1 의 Find-SessionRow 가 뒤지는 자리다.
$sidebarCond = New-Object System.Windows.Automation.PropertyCondition($Auto::NameProperty, '사이드바')
$buttonCond = New-Object System.Windows.Automation.PropertyCondition($Auto::ControlTypeProperty, $Types::Button)
$sidebars = @($win.FindAll($Scope::Descendants, $sidebarCond))
"sidebars=$($sidebars.Count) $((@($sidebars | ForEach-Object {
    $inside = @($_.FindAll($Scope::Descendants, $buttonCond) | Where-Object { try { $_.Current.Name.EndsWith(' 추가 옵션') } catch { $false } })
    "$($_.Current.LocalizedControlType)=$($inside.Count)"
})) -join ', ')"

$button = @($linked | Where-Object { $_.Current.Name -ceq "$Title 추가 옵션" })
"option-button=$($button.Count)"
if ($button.Count -eq 0) { Stop-Unmeasured '제목이 맞는 옵션 버튼이 없다' }
foreach ($one in $button) {
    '--- 옵션 버튼의 조상(가까운 순)과 그 자식 ---'
    $node = $one
    for ($i = 1; $i -le 3; $i++) {
        $node = $walker.GetParent($node)
        if (-not $node) { break }
        "  조상 $i $(Show-Element $node)"
        foreach ($child in @($node.FindAll($Scope::Children, $True_) | Select-Object -First 6)) { "    자식 $(Show-Element $child)" }
    }
}
if (-not $Open) { [Environment]::Exit(0) }
if ($button.Count -ne 1) { Stop-Unmeasured "제목이 같은 옵션 버튼이 $($button.Count)개라 어느 메뉴를 열지 고를 수 없다" }

$target = $button[0]
$before = Get-Snapshot
"state-before=$(Show-State $target)"
"expand=$(Invoke-PatternTimed $target 'expand')"
Start-Sleep -Milliseconds 1000
$new = Get-NewElements $before
$items = @(Select-MenuItem $new)
"state-open=$(Show-State $target) menu-new=$($new.Count) menu-items=$($items.Count) foreground-is-claude=$([int64][RowProbe]::GetForegroundWindow() -eq [int64]$win.Current.NativeWindowHandle)"
'--- 메뉴를 펼친 뒤 새로 생긴 요소 ---'
foreach ($el in $new) { try { "  $(Show-Element $el)" } catch {} }

$item = $items | Where-Object { try { $_.Current.Name -ceq $Submenu } catch { $false } } | Select-Object -First 1
if ($item) {
    $withMenu = Get-Snapshot
    "submenu-state-before=$(Show-State $item)"
    "submenu-expand=$(Invoke-PatternTimed $item 'expand')"
    Start-Sleep -Milliseconds 1000
    $sub = Get-NewElements $withMenu
    $subItems = @(Select-MenuItem $sub)
    "submenu-state-expanded=$(Show-State $item) submenu-new=$($sub.Count) submenu-items=$($subItems.Count)"
    if ($subItems.Count -eq 0) {
        $item.SetFocus()
        Start-Sleep -Milliseconds 300
        $window = [IntPtr]$win.Current.NativeWindowHandle
        if ($window -eq [IntPtr]::Zero) { Stop-Unmeasured 'Claude 창의 핸들이 0 이다' }
        "post-key down=$([RowProbe]::PostMessage($window, 0x0100, [IntPtr]0x27, [IntPtr]0x014D0001)) up=$([RowProbe]::PostMessage($window, 0x0101, [IntPtr]0x27, [IntPtr]([int64]0xC14D0001)))"
        Start-Sleep -Milliseconds 1000
        $sub = Get-NewElements $withMenu
        $subItems = @(Select-MenuItem $sub)
        "submenu-state-key=$(Show-State $item) submenu-new=$($sub.Count) submenu-items=$($subItems.Count)"
    }
    '--- 하위 메뉴를 연 뒤 새로 생긴 요소 ---'
    foreach ($el in $sub) { try { "  $(Show-Element $el)" } catch {} }
} else { "submenu=이름이 '$Submenu' 인 항목이 없다" }

"collapse=$(Invoke-PatternTimed $target 'collapse')"
Start-Sleep -Milliseconds 800
"state-after=$(Show-State $target) left-menu-items=$(@(Select-MenuItem (Get-NewElements $before)).Count)"
if ($items.Count -eq 0) { Stop-Unmeasured '펼친 뒤 새로 생긴 메뉴 항목이 없다' }
if (-not $item) { Stop-Unmeasured "메뉴에 이름이 '$Submenu' 인 항목이 없어 하위 메뉴를 보지 못했다" }
if ($subItems.Count -eq 0) { Stop-Unmeasured '하위 메뉴를 연 뒤 새로 생긴 메뉴 항목이 없다' }
[Environment]::Exit(0)
