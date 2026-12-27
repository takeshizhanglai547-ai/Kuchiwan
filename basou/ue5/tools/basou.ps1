# 婆走 -BASOU- 組み立て・起動・製品版づくり。ue5 フォルダの .bat から呼ばれる（直接さわらなくてよい）
param([ValidateSet('Setup','Run','Package','Village')][string]$Mode = 'Setup')
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$Ver = '5.9'
$Ue5 = Split-Path -Parent $PSScriptRoot
$Proj = Join-Path $Ue5 'Basou.uproject'
$Out = Join-Path $Ue5 'Saved\BasouBuild'
New-Item -ItemType Directory -Force -Path $Out | Out-Null

function Say($t, $c = 'White') { Write-Host $t -ForegroundColor $c }
function Head($t) { Write-Host ''; Write-Host "==== $t ====" -ForegroundColor Cyan }
function Stop-Here($title, $lines) {
    Write-Host ''
    Write-Host "× $title" -ForegroundColor Red
    foreach ($l in $lines) { Write-Host "   $l" -ForegroundColor Yellow }
    Write-Host ''
    exit 1
}

function Find-Engine {
    $c = @()
    if ($env:BASOU_UE) { $c += $env:BASOU_UE }
    try { $c += (Get-ItemProperty -Path "HKLM:\SOFTWARE\EpicGames\Unreal Engine\$Ver" -ErrorAction Stop).InstalledDirectory } catch {}
    $dat = Join-Path $env:ProgramData 'Epic\UnrealEngineLauncher\LauncherInstalled.dat'
    if (Test-Path $dat) {
        try {
            $j = Get-Content -Raw -Encoding UTF8 $dat | ConvertFrom-Json
            foreach ($i in $j.InstallationList) { if ($i.AppName -eq "UE_$Ver") { $c += $i.InstallLocation } }
        } catch {}
    }
    foreach ($d in (Get-PSDrive -PSProvider FileSystem)) { $c += (Join-Path $d.Root "Program Files\Epic Games\UE_$Ver"); $c += (Join-Path $d.Root "Epic Games\UE_$Ver"); $c += (Join-Path $d.Root "UE_$Ver") }
    foreach ($p in $c) { if ($p -and (Test-Path (Join-Path $p 'Engine\Build\BatchFiles\Build.bat'))) { return $p } }
    return $null
}

function Test-Compiler {
    $w = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (-not (Test-Path $w)) { return $null }
    $v = & $w -latest -prerelease -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationVersion
    if ($v) { return [string]($v | Select-Object -First 1) }
    return $null
}

function Test-EditorOpen { return [bool](Get-Process -Name 'UnrealEditor' -ErrorAction SilentlyContinue) }

# 外のプログラムを動かし、出てきた文字を UTF-8 のファイルに残しながら、条件に合う行だけ画面に出す
function Invoke-Logged($file, $exe, $list, $filter) {
    $w = New-Object System.IO.StreamWriter($file, $false, (New-Object System.Text.UTF8Encoding($true)))
    try {
        & $exe @list 2>&1 | ForEach-Object {
            $t = "$_"
            $w.WriteLine($t)
            if (-not $filter -or $t -match $filter) { Write-Host $t }
        }
    } finally { $w.Close() }
}

function Get-Result {
    $r = Join-Path $Out 'report.txt'
    if (-not (Test-Path $r)) { return 'NONE' }
    $m = Select-String -Path $r -Pattern '^RESULT=(\w+)' -Encoding UTF8 | Select-Object -Last 1
    if ($m) { return $m.Matches[0].Groups[1].Value }
    return 'NONE'
}

# 画面なしの起動では素材を組み立てられなかった、という村づくり側からの合図
function Test-NeedEditor {
    $r = Join-Path $Out 'report.txt'
    return (Test-Path $r) -and [bool](Select-String -Path $r -Pattern '^RETRY=EDITOR' -Encoding UTF8 -Quiet)
}

function Build-Village($Ue) {
    Head '村づくり（モデル・素材・音・マップを作る）'
    Say '初めてのときは時間がかかります。文字が流れている間は動いています。閉じないでください。'
    Remove-Item (Join-Path $Out 'report.txt') -ErrorAction SilentlyContinue
    $cmd = Join-Path $Ue 'Engine\Binaries\Win64\UnrealEditor-Cmd.exe'
    $py = (Join-Path $Ue5 'Content\Python\basou_build.py') -replace '\\', '/'
    # -AllowCommandletRendering: これが無いと描画の係がいない起動になり、素材（マテリアル）を組み立てられない（5.9 の決まり）
    Invoke-Logged (Join-Path $Out 'village_log.txt') $cmd @("$Proj", '-run=pythonscript', "-script=`"$py`"", '-AllowCommandletRendering', '-unattended', '-nopause', '-nosplash', '-stdout') '婆走|Error:|Fatal'
    $r = Get-Result
    if ($r -eq 'NONE' -or $r -eq 'ABORT' -or (Test-NeedEditor)) {
        Say '画面なしの方法では仕上がりませんでした。エディターを開いて同じ作業をします（窓が開きます。終わるまで触らないでください）。' 'Yellow'
        Remove-Item (Join-Path $Out 'report.txt') -ErrorAction SilentlyContinue
        $p = Start-Process -FilePath $cmd -ArgumentList "`"$Proj`"", "-ExecutePythonScript=`"$py`"" -PassThru
        while (-not $p.HasExited) { Start-Sleep -Seconds 3 }   # 終わるとエディターは自分で閉じる
        $r = Get-Result
    }
    $jp = Join-Path $Out '村づくり報告.txt'
    if ($r -eq 'OK') { Say '○ 村ができました。' 'Green' }
    elseif ($r -eq 'PARTIAL') {
        Start-Process notepad.exe "`"$jp`""
        Stop-Here '村に、できていない物が残っています（開いた報告の「失敗」を見てください）。先に直してください。' @(
            '1. もう一度 SETUP_WINDOWS.bat をダブルクリックする（失敗した物だけを作り直します）',
            '2. 同じ失敗が残るときは、PROMPTS_JA.md の「3. 村づくりの失敗を直してもらう」を Claude Code に貼る',
            '直さずに始めると、色や形が抜けていたり、地面をすり抜けて落ちたりすることがあります。',
            "記録: $Out\village_log.txt")
    }
    else {
        if (Test-Path $jp) { Start-Process notepad.exe "`"$jp`"" }
        Stop-Here '村づくりが最後まで終わりませんでした。' @('PROMPTS_JA.md の「3. 村づくりの失敗を直してもらう」を Claude Code に貼ってください。', "記録: $Out\village_log.txt")
    }
}

Head "婆走 -BASOU-  Unreal Engine $Ver 版"
Say 'この UE5 版は、作者側の Unreal Engine $Ver 実機ではまだ動かしていません。止まったら PROMPTS_JA.md を使ってください。'.Replace('$Ver', $Ver) 'DarkYellow'
$Ue = Find-Engine
if (-not $Ue) {
    Stop-Here "Unreal Engine $Ver が見つかりません。" @(
        '1. Epic Games Launcher を開く → 上の「Unreal Engine」→「ライブラリ」',
        "2. 「+」を押して $Ver を選び、インストールする",
        '3. 終わったら、もう一度このファイルをダブルクリックする',
        'すでに別の場所へ入れているときは、Claude Code に「環境変数 BASOU_UE に UE_5.9 のフォルダを設定して」と頼んでください。')
}
Say "エンジン: $Ue"
if ($Ue5 -match '[^\x00-\x7F]') { Say '注意: フォルダの場所に日本語が入っています。うまくいかないときは C:\Kuchiwan のような英数字だけの場所へ移してください。' 'Yellow' }
$ed = Join-Path $Ue 'Engine\Binaries\Win64\UnrealEditor.exe'

if ($Mode -eq 'Run') {
    if (-not (Test-Path (Join-Path $Ue5 'Content\Basou\Maps\L_Basou.umap'))) { Stop-Here '村がまだ作られていません。' @('先に SETUP_WINDOWS.bat をダブルクリックして、最後まで終わらせてください。') }
    if ((Get-Result) -ne 'OK') { Say '注意: 前回の村づくりは、全部うまくできたとは確かめられていません。見た目や足場がおかしいときは、先に SETUP_WINDOWS.bat をもう一度動かしてください。' 'Yellow' }
    Say 'ゲームを始めます。最初の1回は、画面が出るまで長く待つことがあります（やめるときは Esc のメニューから、または Alt+F4）。'
    Start-Process -FilePath $ed -ArgumentList "`"$Proj`"", '-game', '-windowed', '-ResX=1920', '-ResY=1080'
    exit 0
}

$vs = Test-Compiler
if (-not $vs -or [int]($vs.Split('.')[0]) -lt 17) {
    Stop-Here 'C++ を組み立てる道具（Visual Studio）が見つかりません。' @(
        '1. https://visualstudio.microsoft.com/ja/downloads/ から「Visual Studio 2026 Community」（無料）を入れる',
        '2. インストール画面で「C++ によるゲーム開発」に印を付けて進める',
        '   （すでに入っているなら「Visual Studio Installer」→「変更」で印を付ける）',
        '3. 終わったら PC を再起動し、もう一度このファイルをダブルクリックする')
}
Say "Visual Studio: $vs"
if (Test-EditorOpen) { Stop-Here 'Unreal Editor が開いたままです。' @('エディターを保存して閉じてから、もう一度このファイルをダブルクリックしてください。') }

if ($Mode -eq 'Package') {
    if (-not (Test-Path (Join-Path $Ue5 'Content\Basou\Maps\L_Basou.umap'))) { Stop-Here '村がまだ作られていません。' @('先に SETUP_WINDOWS.bat を最後まで終わらせてください。') }
    Head '配れる形（Windows用）を作る'
    $dst = Join-Path $Ue5 'Packaged'
    Invoke-Logged (Join-Path $Out 'package_log.txt') (Join-Path $Ue 'Engine\Build\BatchFiles\RunUAT.bat') @('BuildCookRun', "-project=$Proj", '-noP4', '-platform=Win64', '-clientconfig=Shipping', '-build', '-cook', '-stage', '-pak', '-archive', "-archivedirectory=$dst", '-unattended', '-utf8output') ''
    if ($LASTEXITCODE -ne 0) { Stop-Here '製品版づくりに失敗しました。' @('PROMPTS_JA.md の「8. 製品版づくりの失敗を直してもらう」を Claude Code に貼ってください。', "記録: $Out\package_log.txt") }
    Say "○ できました: $dst" 'Green'
    Say 'このフォルダの中身を全部いっしょに渡せば、Unreal Engine が無い Windows PC でも遊べます。'
    Start-Process explorer.exe "`"$dst`""
    exit 0
}

if ($Mode -eq 'Setup') {
    Head 'ゲーム本体（C++）の組み立て'
    $env:VSLANG = '1033'
    Invoke-Logged (Join-Path $Out 'build_log.txt') (Join-Path $Ue 'Engine\Build\BatchFiles\Build.bat') @('BasouEditor', 'Win64', 'Development', "-Project=$Proj", '-WaitMutex') ''
    if ($LASTEXITCODE -ne 0) {
        Stop-Here '組み立てに失敗しました（最初の1回は起こりえます。直せます）。' @(
            '1. このフォルダ（ue5）で Claude Code を開く',
            '2. PROMPTS_JA.md の「1. 最初の組み立てエラーを直してもらう」を貼る',
            "記録: $Out\build_log.txt")
    }
    Say '○ 組み立て完了' 'Green'
}
Build-Village $Ue
Head 'エディターを開きます'
if (-not (Test-EditorOpen)) { Start-Process -FilePath $ed -ArgumentList "`"$Proj`"" }
Say '開いたら、画面の上にある緑色の ▶（プレイ）を押すと始まります。最初は「シェーダーのコンパイル」が終わるまで待ってください。' 'Green'
exit 0
