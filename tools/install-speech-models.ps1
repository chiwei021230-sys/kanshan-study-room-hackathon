param(
    [ValidateSet('sensevoice', 'paraformer', 'whisper')]
    [string[]]$Model = @('sensevoice', 'paraformer', 'whisper')
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$catalog = Get-Content -LiteralPath (Join-Path $project 'local-speech-models.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$install = Join-Path $project '.local-asr'

foreach ($id in $Model) {
    $entry = $catalog.$id
    $folder = Join-Path $install $entry.directory
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    foreach ($property in $entry.files.PSObject.Properties) {
        $file = $property.Value
        $target = Join-Path $folder $file.name
        if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $file.sha256) {
            continue
        }
        $partial = $target + '.' + [guid]::NewGuid().ToString('N') + '.part'
        $url = 'https://huggingface.co/' + $entry.repository + '/resolve/' + $entry.revision + '/' + $file.name + '?download=true'
        try {
            Write-Host ('正在下载 ' + $id + ' / ' + $file.name)
            curl.exe --fail --location --silent --show-error --retry 2 --connect-timeout 20 --max-time 600 --output $partial $url
            if ($LASTEXITCODE -ne 0) { throw ('下载失败，请重试 ' + $url) }
            if ((Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash -ne $file.sha256) {
                throw ('模型校验失败 ' + $file.name)
            }
            Move-Item -LiteralPath $partial -Destination $target -Force
        } finally {
            if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial }
        }
    }
    Write-Host ($id + ' 模型文件已就绪')
}
