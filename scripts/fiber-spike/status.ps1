# Read-only status for the two local Fiber testnet nodes.

$ErrorActionPreference = 'Stop'
$nodes = @(
    @{ Name = 'buyer'; Url = 'http://127.0.0.1:8227' },
    @{ Name = 'merchant'; Url = 'http://127.0.0.1:8237' }
)

function Invoke-Rpc {
    param(
        [string]$Url,
        [string]$Method,
        [object]$Params = @{}
    )

    $body = @{
        jsonrpc = '2.0'
        id      = 1
        method  = $Method
        params  = @($Params)
    } | ConvertTo-Json -Depth 10

    return Invoke-RestMethod -Uri $Url -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 5
}

$results = foreach ($node in $nodes) {
    try {
        $info = Invoke-Rpc -Url $node.Url -Method 'node_info'
        $channels = Invoke-Rpc -Url $node.Url -Method 'list_channels'
        $channelCount = @($channels.result.channels).Count

        [pscustomobject]@{
            Node     = $node.Name
            Rpc      = $node.Url
            Pubkey   = $info.result.pubkey
            Version  = $info.result.version
            Channels = $channelCount
        }
    }
    catch {
        [pscustomobject]@{
            Node     = $node.Name
            Rpc      = $node.Url
            Pubkey   = 'UNREACHABLE'
            Version  = ''
            Channels = ''
        }
    }
}

$results | Format-Table -AutoSize
