$ErrorActionPreference = 'Stop'
$jar = Join-Path $PSScriptRoot 'backend\target\backend-0.0.1-SNAPSHOT.jar'
if (!(Test-Path -LiteralPath $jar)) { throw 'Build the backend with mvn verify first.' }
foreach ($name in 'RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET') {
    $value = [Environment]::GetEnvironmentVariable($name, 'User')
    if ($value) { [Environment]::SetEnvironmentVariable($name, $value, 'Process') }
}
if ($env:RAZORPAY_KEY_ID -and $env:RAZORPAY_KEY_ID -cnotmatch '^rzp_test_[A-Za-z0-9]+$') {
    throw 'Only Razorpay test keys are supported.'
}
java -jar $jar --server.address=127.0.0.1
