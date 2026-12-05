# Read-only RUSD balance check for the two local Fiber node addresses.
# Queries the CKB testnet indexer for cells whose lock is the node's address
# and whose type script is RUSD. Testnet only; no keys, no writes.
#
# Usage:
#   .\check-rusd.ps1
#   .\check-rusd.ps1 -RpcUrl https://testnet.ckbapp.dev/

param(
    [string]$RpcUrl = 'https://testnet.ckbapp.dev/'
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$addressesPath = Join-Path $root 'addresses.json'

if (-not (Test-Path $addressesPath)) {
    throw "Missing $addressesPath. Run .\setup-nodes.ps1 first."
}

# RUSD type script (pinned testnet config; 8 decimals).
$rusd = @{
    CodeHash = '0x1142755a044bf2ee358cba9f2da187ce928c91cd4dc8692ded0337efa677d21a'
    HashType = 'type'
    Args     = '0x878fcc6f1f08d48e87bb1c3b3d5083f23f8a39c5d5c764f253b55b998526439b'
}

# Standard secp256k1 blake160 lock.
$lockCodeHash = '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8'

function Invoke-CkbRpc {
    param(
        [string]$Method,
        [object[]]$Params
    )

    $body = @{
        jsonrpc = '2.0'
        id      = 1
        method  = $Method
        params  = $Params
    } | ConvertTo-Json -Depth 10

    $response = Invoke-RestMethod -Uri $RpcUrl -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 30
    if ($response.error) {
        throw "CKB RPC error: $($response.error.message)"
    }
    return $response.result
}

function ConvertFrom-LittleEndianU128 {
    param([string]$HexData)

    if (-not $HexData -or $HexData.Length -lt 34) {
        return [System.Numerics.BigInteger]::Zero
    }

    # Cell data is a 16-byte little-endian u128; take the first 32 hex chars.
    $bytes = $HexData.Substring(2, 32)
    $reversed = -join (15..0 | ForEach-Object { $bytes.Substring($_ * 2, 2) })
    return [System.Numerics.BigInteger]::Parse($reversed, 'HexNumber')
}

function Get-RusdBalance {
    param([string]$LockArg)

    $total = [System.Numerics.BigInteger]::Zero
    $cellCount = 0
    $after = $null
    $pages = 0

    do {
        $searchKey = @{
            script      = @{
                code_hash = $lockCodeHash
                hash_type = 'type'
                args      = $LockArg
            }
            script_type = 'lock'
            filter      = @{
                script = @{
                    code_hash = $rusd.CodeHash
                    hash_type = $rusd.HashType
                    args      = $rusd.Args
                }
            }
        }

        $result = Invoke-CkbRpc -Method 'get_cells' -Params @($searchKey, 'asc', '0x64', $after)

        foreach ($cell in @($result.objects)) {
            $total += ConvertFrom-LittleEndianU128 -HexData $cell.output_data
            $cellCount++
        }

        $after = $result.last_cursor
        $pages++
    } while ($after -and $after -ne '0x' -and $pages -lt 20)

    return [pscustomobject]@{
        BaseUnits = $total
        Rusd      = [double]$total / 1e8
        Cells     = $cellCount
    }
}

$rows = foreach ($node in (Get-Content $addressesPath -Raw | ConvertFrom-Json)) {
    $balance = Get-RusdBalance -LockArg $node.LockArg

    [pscustomobject]@{
        Node      = $node.Node
        RUSD      = ('{0:N8}' -f $balance.Rusd)
        BaseUnits = $balance.BaseUnits.ToString()
        Cells     = $balance.Cells
        Address   = $node.TestnetAddress
    }
}

foreach ($row in $rows) {
    $row | Format-List Node, RUSD, BaseUnits, Cells, Address
}

$buyer = @($rows | Where-Object { $_.Node -eq 'buyer' })[0]
if ($buyer -and [double]$buyer.RUSD.Replace(',', '') -gt 0) {
    Write-Output "Buyer RUSD received: $($buyer.RUSD). Next: open the 20 RUSD channel (see docs/fiber.md section 6)."
} else {
    Write-Output 'Buyer RUSD not received yet.'
}
