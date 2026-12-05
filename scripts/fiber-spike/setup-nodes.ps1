# Holdly Fiber spike — local two-node setup (Windows x64, testnet only).
#
# Creates node-buyer/ and node-merchant/ with:
#   - fnn.exe + fnn-cli.exe from the pinned v0.10.1 portable archive
#   - the bundled testnet config, with local ports and node names
#   - a fresh secp256k1 key in ckb/key (never commit this)
#   - a local .env.local with throwaway testnet key passwords (never commit this)
#
# It does NOT fund the nodes. Funding is a manual faucet step:
#   CKB:  https://faucet.nervos.org
#   RUSD: https://testnet0815.stablepp.xyz/faucet (claim to the buyer address)
#
# Usage:
#   .\setup-nodes.ps1
#   .\setup-nodes.ps1 -ForceConfig   # regenerate config.yml, keep keys

param(
    [switch]$ForceConfig
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dist = Join-Path $root 'dist\fnn-v0.10.1'
$ckbCli = Join-Path $root 'dist\ckb-cli\ckb-cli_v1.12.0_x86_64-pc-windows-msvc\ckb-cli.exe'
$templateConfig = Join-Path $dist 'config\testnet\config.yml'

foreach ($required in @(
    (Join-Path $dist 'fnn.exe'),
    (Join-Path $dist 'fnn-cli.exe'),
    $templateConfig,
    $ckbCli
)) {
    if (-not (Test-Path $required)) {
        throw "Missing required file: $required. Run the download/extract steps in README.md first."
    }
}

function New-RandomHex {
    param([int]$ByteCount)
    $bytes = New-Object byte[] $ByteCount
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($bytes)
    }
    finally {
        $rng.Dispose()
    }
    return (-join ($bytes | ForEach-Object { $_.ToString('x2') }))
}

function Get-KeyInfo {
    param([string]$KeyPath)

    # ckb-cli prints a ckb.toml hint to stderr. Capture the streams separately so
    # Windows PowerShell does not turn that hint into a NativeCommandError.
    $stdoutPath = [System.IO.Path]::GetTempFileName()
    $stderrPath = [System.IO.Path]::GetTempFileName()
    try {
        $arguments = @(
            'util', 'key-info',
            '--privkey-path', $KeyPath,
            '--output-format', 'json',
            '--local-only'
        )
        $process = Start-Process -FilePath $ckbCli -ArgumentList $arguments `
            -NoNewWindow -Wait -PassThru `
            -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath

        if ($process.ExitCode -ne 0) {
            $stderr = Get-Content $stderrPath -Raw -ErrorAction SilentlyContinue
            throw "ckb-cli key-info failed for $KeyPath (exit $($process.ExitCode)).`n$stderr"
        }

        $raw = Get-Content $stdoutPath -Raw
    }
    finally {
        Remove-Item $stdoutPath, $stderrPath -Force -ErrorAction SilentlyContinue
    }

    $jsonStart = $raw.IndexOf('{')
    if ($jsonStart -lt 0) {
        throw "Could not parse ckb-cli key-info output for $KeyPath.`n$raw"
    }

    $info = $raw.Substring($jsonStart) | ConvertFrom-Json
    return [pscustomobject]@{
        TestnetAddress = $info.address.testnet
        LockArg        = $info.lock_arg
        CkbPubkey      = $info.pubkey
    }
}

function Set-ConfigValue {
    param(
        [string]$Content,
        [string]$Old,
        [string]$New,
        [string]$Label
    )

    if (-not $Content.Contains($Old)) {
        throw "Config template is missing expected value for ${Label}: $Old"
    }

    return $Content.Replace($Old, $New)
}

function New-Node {
    param(
        [string]$Name,
        [string]$NodeName,
        [string]$RpcPort,
        [string]$P2pPort,
        [switch]$Merchant
    )

    $nodeDir = Join-Path $root "node-$Name"
    $ckbDir = Join-Path $nodeDir 'ckb'
    New-Item -ItemType Directory -Force -Path $ckbDir | Out-Null

    foreach ($binary in @('fnn.exe', 'fnn-cli.exe')) {
        $destination = Join-Path $nodeDir $binary
        if (-not (Test-Path $destination)) {
            Copy-Item (Join-Path $dist $binary) $destination
        }
    }

    $configPath = Join-Path $nodeDir 'config.yml'
    if ($ForceConfig -or -not (Test-Path $configPath)) {
        $config = [System.IO.File]::ReadAllText($templateConfig)

        $config = Set-ConfigValue $config `
            'listening_addr: "/ip4/0.0.0.0/tcp/8228"' `
            "listening_addr: `"/ip4/127.0.0.1/tcp/$P2pPort`"" `
            'fiber.listening_addr'

        $config = Set-ConfigValue $config `
            'announce_listening_addr: true' `
            'announce_listening_addr: false' `
            'fiber.announce_listening_addr'

        $config = Set-ConfigValue $config `
            'listening_addr: "127.0.0.1:8227"' `
            "listening_addr: `"127.0.0.1:$RpcPort`"" `
            'rpc.listening_addr'

        $config = Set-ConfigValue $config `
            'auto_accept_amount: 1000000000' `
            'auto_accept_amount: 2000000000' `
            'ckb.udt_whitelist.auto_accept_amount'

        $config = Set-ConfigValue $config `
            '  chain: testnet' `
            "  chain: testnet`n  announced_node_name: `"$NodeName`"" `
            'fiber.chain'

        if ($Merchant) {
            $config = Set-ConfigValue $config `
                '  # store_sync_writes: false' `
                '  store_sync_writes: true' `
                'fiber.store_sync_writes'
        }

        [System.IO.File]::WriteAllText($configPath, $config, [System.Text.UTF8Encoding]::new($false))
    }

    $keyPath = Join-Path $ckbDir 'key'
    if (-not (Test-Path $keyPath)) {
        [System.IO.File]::WriteAllText(
            $keyPath,
            (New-RandomHex 32) + "`n",
            [System.Text.UTF8Encoding]::new($false)
        )
    }

    $info = Get-KeyInfo $keyPath

    return [pscustomobject]@{
        Node           = $Name
        NodeName       = $NodeName
        RpcUrl         = "http://127.0.0.1:$RpcPort"
        P2pAddress     = "/ip4/127.0.0.1/tcp/$P2pPort"
        TestnetAddress = $info.TestnetAddress
        LockArg        = $info.LockArg
        CkbPubkey      = $info.CkbPubkey
        FiberPubkey    = $null  # set from node_info after the node starts
    }
}

$buyer = New-Node -Name 'buyer' -NodeName 'holdly-buyer' -RpcPort '8227' -P2pPort '8228'
$merchant = New-Node -Name 'merchant' -NodeName 'holdly-merchant' -RpcPort '8237' -P2pPort '8238' -Merchant

$envPath = Join-Path $root '.env.local'
if (-not (Test-Path $envPath)) {
    $lines = @(
        "BUYER_FIBER_PASSWORD=$(New-RandomHex 24)",
        "MERCHANT_FIBER_PASSWORD=$(New-RandomHex 24)"
    )
    [System.IO.File]::WriteAllLines($envPath, $lines, [System.Text.UTF8Encoding]::new($false))
}

$addressesPath = Join-Path $root 'addresses.json'
@($buyer, $merchant) | ConvertTo-Json -Depth 5 | Set-Content -Path $addressesPath -Encoding UTF8

Write-Host ''
Write-Host 'Fiber spike nodes prepared.' -ForegroundColor Green
Write-Host ''
$buyer | Format-List Node, NodeName, RpcUrl, P2pAddress, TestnetAddress, LockArg, CkbPubkey
$merchant | Format-List Node, NodeName, RpcUrl, P2pAddress, TestnetAddress, LockArg, CkbPubkey
Write-Host "Addresses written to: $addressesPath"
Write-Host "Passwords written to: $envPath (testnet only; never commit)"
Write-Host ''
Write-Host 'Next: fund BOTH testnet addresses with CKB from https://faucet.nervos.org' -ForegroundColor Yellow
Write-Host 'Then claim testnet RUSD to the BUYER address from https://testnet0815.stablepp.xyz/faucet' -ForegroundColor Yellow
