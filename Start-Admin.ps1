[CmdletBinding()]
param([switch]$Generate,[switch]$SetPassword)
$ErrorActionPreference='Stop'
$path=Join-Path $env:LOCALAPPDATA 'ShopEase\admin.xml'
$base='http://127.0.0.1:8080/api'
$jar=Join-Path $PSScriptRoot 'backend\target\backend-0.0.1-SNAPSHOT.jar'
function Confirm-ShopLogin($account) {
    $s=Invoke-RestMethod "$base/session" -SessionVariable client -MaximumRedirection 0
    $null=Invoke-RestMethod "$base/login" -WebSession $client -Method Post -Headers @{'X-CSRF-TOKEN'=$s.token} -Body @{username=$account.UserName;password=$account.GetNetworkCredential().Password} -MaximumRedirection 0
    $s=Invoke-RestMethod "$base/session" -WebSession $client
    if($s.user.role -ne 'ADMIN'){throw 'Administrator role required'}
    $headers=@{'X-CSRF-TOKEN'=$s.token}
    try {
        $null=Invoke-RestMethod "$base/admin" -WebSession $client
        if($SetPassword){
            $next=Read-Host 'Choose a unique new admin password (10+ characters)' -AsSecureString
            $new=[pscredential]::new($account.UserName,$next)
            $repeat=[pscredential]::new($account.UserName,(Read-Host 'Repeat new password' -AsSecureString))
            if($new.GetNetworkCredential().Password -cne $repeat.GetNetworkCredential().Password){throw 'Passwords differ'}
            if($next.Length -lt 10 -or [Text.Encoding]::UTF8.GetByteCount($new.GetNetworkCredential().Password) -gt 72){throw 'Use at least 10 characters and at most 72 UTF-8 bytes'}
            $body=@{old=$account.GetNetworkCredential().Password;password=$new.GetNetworkCredential().Password}|ConvertTo-Json
            $null=Invoke-RestMethod "$base/profile" -WebSession $client -Headers $headers -Method Put -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
            Write-Host 'Password changed. Checking the new login.'
        }
    } finally {
        $null=Invoke-RestMethod "$base/logout" -WebSession $client -Headers $headers -Method Post
    }
    if($SetPassword){
        $SetPassword=$false
        Confirm-ShopLogin $new
        Remove-Item -LiteralPath $path
    } else { Write-Host 'Administrator access verified.' }
}
if($SetPassword){
    if($Generate){throw 'Choose one action'}
    $listener=Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 8080 -State Listen
    $server=Get-CimInstance Win32_Process -Filter ("ProcessId="+$listener.OwningProcess)
    if($server.Name -ne 'java.exe' -or $server.CommandLine -notlike '*backend-0.0.1-SNAPSHOT.jar*'){throw 'Start the ShopEase JAR on 127.0.0.1:8080 first'}
    Confirm-ShopLogin (Import-Clixml -LiteralPath $path)
    return
}
if(!(Test-Path $jar)){throw 'Run mvn verify in backend first'}
if(Get-NetTCPConnection -State Listen -LocalPort 8080 -ErrorAction SilentlyContinue){throw 'Stop the ShopEase backend on 8080 first.'}
if($Generate){
    if(!(Test-Path $path)){
        $null=New-Item -ItemType Directory -Force (Split-Path $path)
        $bytes=New-Object byte[] 30
        $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes)
        $rng.Dispose()
        $secret=ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
        $c=[pscredential]::new('admin-'+[guid]::NewGuid().ToString('N').Substring(0,8)+'@shopease.test',$secret)
        $c | Export-Clixml -Path $path -NoClobber
    }
    $c=Import-Clixml -LiteralPath $path
}else{
    $c=Get-Credential -Message 'New ShopEase admin email and unique password'
    if(!$c){return}
}
$start=New-Object Diagnostics.ProcessStartInfo
$start.FileName=(Get-Command java.exe).Source
$start.Arguments='-jar "'+$jar+'" --server.address=127.0.0.1 --spring.profiles.active=dev --server.port=8080'
$start.UseShellExecute=$false
$start.CreateNoWindow=$true
$start.EnvironmentVariables['DEV_ADMIN_EMAIL']=$c.UserName
$start.EnvironmentVariables['DEV_ADMIN_PASSWORD']=$c.GetNetworkCredential().Password
$child=[Diagnostics.Process]::Start($start)
$start.EnvironmentVariables.Remove('DEV_ADMIN_PASSWORD')
try {
    for($i=0;$i -lt 90;$i++){
        if($child.HasExited){throw 'Backend startup failed'}
        if(Get-NetTCPConnection -State Listen -LocalPort 8080 -OwningProcess $child.Id -ErrorAction SilentlyContinue){break}
        Start-Sleep 1
    }
    if($i -ge 90){throw 'Backend startup timeout'}
    Start-Sleep 3
    Confirm-ShopLogin $c
    Write-Host ('Admin email: '+$c.UserName)
} finally {
    if(!$child.HasExited){$child.Kill();$child.WaitForExit()}
}
