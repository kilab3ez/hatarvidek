$ErrorActionPreference = 'Stop'

if (-not ('CodexCursorReset.NativeMethods' -as [type])) {
    Add-Type -Namespace CodexCursorReset -Name NativeMethods -MemberDefinition @'
        [System.Runtime.InteropServices.DllImport("user32.dll", SetLastError = true)]
        [return: System.Runtime.InteropServices.MarshalAs(System.Runtime.InteropServices.UnmanagedType.Bool)]
        public static extern bool SystemParametersInfo(uint action, uint param, System.IntPtr value, uint flags);
'@
}

# SPI_SETCURSORS (0x0057) reloads the cursor scheme; SPIF_SENDCHANGE (0x0002) broadcasts it.
$success = [CodexCursorReset.NativeMethods]::SystemParametersInfo(0x0057, 0, [System.IntPtr]::Zero, 0x0002)
if (-not $success) {
    $code = [System.Runtime.InteropServices.Marshal]::GetLastWin32Error()
    throw "Windows cursor refresh failed (Win32 error $code)."
}

Write-Output 'Windows cursor scheme refreshed.'
