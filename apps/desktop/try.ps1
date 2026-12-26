# Tries the window as a person would, on a machine where Trame does not answer (spec 074): its size at
# rest, held and let go against an edge, its place after a restart. Run by the workflow, never at home:
# it takes the mouse.
param([string]$Exe, [string]$Shots = 'shots', [switch]$Online)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class W {
  public struct R { public int L, T, Ri, B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int x, int y, uint d, UIntPtr e);
}
'@
[void][W]::SetProcessDPIAware()
New-Item -ItemType Directory -Force $Shots | Out-Null
function Get-Box {
  $h = [W]::FindWindow('Tauri Window', 'Trame'); if ($h -eq [IntPtr]::Zero) { $h = [W]::FindWindow([NullString]::Value, 'Trame') }
  $r = New-Object W+R; [void][W]::GetWindowRect($h, [ref]$r); $i = New-Object W+R; [void][W]::GetClientRect($h, [ref]$i)
  # W and H: what is seen; the rest: the window as Windows counts it, its shadow included.
  [pscustomobject]@{ L = $r.L; T = $r.T; W = $i.Ri; H = $i.B; R = $r.Ri; B = $r.B }
}
function Save-Shot($name) {
  $s = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $b = New-Object Drawing.Bitmap $s.Width, $s.Height
  [Drawing.Graphics]::FromImage($b).CopyFromScreen(0, 0, 0, 0, $b.Size); $b.Save("$PWD/$Shots/$name.png")
}
function Move-Held($x, $y) {
  $b = Get-Box; $fx = $b.L + 28; $fy = $b.T + 28
  [void][W]::SetCursorPos($fx, $fy); Start-Sleep -Milliseconds 300
  [W]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
  foreach ($i in 1..20) { [void][W]::SetCursorPos($fx + ($x - $fx) * $i / 20, $fy + ($y - $fy) * $i / 20); Start-Sleep -Milliseconds 25 }
  [W]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 1200
}
$script:bad = 0
function Test-That($what, $ok, $seen) { "$(if ($ok) { 'ok ' } else { 'NO ' }) $what : $($seen | ConvertTo-Json -Compress)"; if (-not $ok) { $script:bad++ } }

$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
if ($Online) {
  # Trame answers: with nobody signed in, it shows how to sign in. The window must take that size, and
  # not keep the height it had at rest (spec 080, D3).
  $run = Start-Process $Exe -PassThru
  foreach ($i in 1..90) { Start-Sleep -Milliseconds 500; $b = Get-Box; if ($b.W -eq 360 -and $b.H -gt 120) { break } }
  Start-Sleep 1; $b = Get-Box; Save-Shot 'online'
  Test-That 'D3 a page of Trame opens the window to its own height' ($b.W -eq 360 -and $b.H -gt 120 -and $b.T -ge 0 -and $b.B -le $area.Bottom) $b
  Stop-Process $run; exit $script:bad
}
$run = Start-Process $Exe -PassThru
foreach ($i in 1..100) { Start-Sleep -Milliseconds 100; $first = Get-Box; if ($first.W -gt 0 -and $first.B -eq $area.Bottom) { break } }
Test-That 'W1 at rest, 56 by 56' ($first.W -eq 56 -and $first.H -eq 56) $first
Start-Sleep 8; $b = Get-Box; Save-Shot 'waits'
Test-That 'it grows to say why it waits, its corner staying' ($b.W -eq 268 -and $b.R -eq $first.R -and $b.B -eq $first.B) $b
Move-Held 300 300; $b = Get-Box; Save-Shot 'left'
Test-That 'W4 let go on the left half, it joins the left edge' ($b.L -eq $area.Left -and [Math]::Abs($b.T - 272) -lt 12) $b
Move-Held ($area.Right - 300) 420; $r = Get-Box; Save-Shot 'right'
Test-That 'W4 let go on the right half, it joins the right edge' ($r.R -eq $area.Right) $r
Move-Held 200 420; $kept = Get-Box
Stop-Process $run; Start-Sleep 2; $run = Start-Process $Exe -PassThru; Start-Sleep 9; $b = Get-Box; Save-Shot 'again'
Test-That 'W5 started again, it is where it was' ($b.L -eq $kept.L -and $b.B -eq $kept.B) $b
Stop-Process $run
exit $script:bad
