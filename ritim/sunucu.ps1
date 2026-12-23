# GEON Ritim yerel sunucusu. OyunuAc.bat bunu çalıştırır.
# Yalnız bu bilgisayardan (localhost) erişilir ve yalnız bu klasörü sunar.
param(
    [int]$Port = 8123,
    [switch]$TarayiciAcma
)

$ErrorActionPreference = 'Stop'
$kok = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'

$mime = @{
    '.html' = 'text/html; charset=utf-8'
    '.js'   = 'text/javascript; charset=utf-8'
    '.mjs'  = 'text/javascript; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.md'   = 'text/plain; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.png'  = 'image/png'
    '.webp' = 'image/webp'
    '.ico'  = 'image/x-icon'
    '.mp3'  = 'audio/mpeg'
    '.ogg'  = 'audio/ogg'
    '.wav'  = 'audio/wav'
    '.mid'  = 'audio/midi'
    '.woff2' = 'font/woff2'
}

# Port doluysa sıradakini dene.
$dinleyici = $null
foreach ($p in $Port..($Port + 19)) {
    $deneme = $null
    try {
        $deneme = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback, $p)
        $deneme.ExclusiveAddressUse = $true
        $deneme.Start()
        $deneme.Stop()
        $aday = New-Object Net.HttpListener
        $aday.Prefixes.Add("http://localhost:$p/")
        $aday.Start()
        $dinleyici = $aday
        $Port = $p
        break
    } catch {
        if ($deneme) { $deneme.Stop() }
    }
}
if (-not $dinleyici) {
    Write-Host 'Boş port bulunamadı, sunucu açılamadı.'
    exit 1
}

$adres = "http://localhost:$Port/deneme.html"
Write-Host "GEON Ritim: $adres"
Write-Host 'Oynarken bu pencere açık kalsın. Bitince pencereyi kapat.'
if (-not $TarayiciAcma) {
    try { Start-Process $adres } catch { Write-Host 'Tarayıcı açılamadı, adresi elle aç.' }
}

function Send-Yanit($yanit, [int]$kod, [string]$tur, [byte[]]$veri, [bool]$govde) {
    $yanit.StatusCode = $kod
    $yanit.ContentType = $tur
    $yanit.Headers['Cache-Control'] = 'no-store'
    $yanit.Headers['X-Content-Type-Options'] = 'nosniff'
    $yanit.ContentLength64 = $veri.Length
    if ($govde) { $yanit.OutputStream.Write($veri, 0, $veri.Length) }
}

function Get-Dosya([string]$yol) {
    # Klasörün içindeki dosyanın tam yolunu verir, dışarı çıkıyorsa hiçbir şey vermez.
    $goreli = [Uri]::UnescapeDataString($yol).TrimStart('/')
    if ($goreli -eq '') { $goreli = 'deneme.html' }
    if ($goreli -match '[:\\]' -or ($goreli -split '/') -contains '..') { return $null }
    $tam = [IO.Path]::GetFullPath([IO.Path]::Combine($kok, $goreli))
    if (-not $tam.StartsWith($kok, [StringComparison]::OrdinalIgnoreCase)) { return $null }
    return $tam
}

try {
    while ($dinleyici.IsListening) {
        # Kısa beklemeler Ctrl+C'nin çalışmasını sağlar.
        $bekleyen = $dinleyici.GetContextAsync()
        while (-not $bekleyen.AsyncWaitHandle.WaitOne(250)) { }
        $baglam = $bekleyen.GetAwaiter().GetResult()
        $istek = $baglam.Request
        $yanit = $baglam.Response
        try {
            $metin = 'text/plain; charset=utf-8'
            $govde = $istek.HttpMethod -ne 'HEAD'
            $hata = { param($m) , [Text.Encoding]::UTF8.GetBytes($m) }
            # Windows portu tüm ağ kartlarında dinler, başka cihazdan geleni burada reddet.
            if (-not [Net.IPAddress]::IsLoopback($istek.RemoteEndPoint.Address)) {
                Send-Yanit $yanit 403 $metin (& $hata 'Yasak') $govde
                continue
            }
            if ($istek.HttpMethod -notin 'GET', 'HEAD') {
                Send-Yanit $yanit 405 $metin (& $hata 'Desteklenmiyor') $govde
                continue
            }
            $dosya = $null
            try { $dosya = Get-Dosya ($istek.RawUrl -split '[?#]')[0] } catch { }
            if (-not $dosya) {
                Send-Yanit $yanit 403 $metin (& $hata 'Yasak') $govde
            } elseif (-not [IO.File]::Exists($dosya)) {
                Send-Yanit $yanit 404 $metin (& $hata 'Bulunamadı') $govde
            } else {
                $tur = $mime[[IO.Path]::GetExtension($dosya).ToLowerInvariant()]
                if (-not $tur) { $tur = 'application/octet-stream' }
                Send-Yanit $yanit 200 $tur ([IO.File]::ReadAllBytes($dosya)) $govde
            }
        } catch {
            # Tarayıcı bağlantıyı yarıda kesebilir, sunucu çalışmaya devam eder.
            Write-Host "İstek tamamlanamadı: $($_.Exception.Message)"
        } finally {
            try { $yanit.Close() } catch { }
        }
    }
} finally {
    $dinleyici.Close()
}
