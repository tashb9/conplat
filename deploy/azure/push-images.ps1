param(
    [string]$Username = "wakeuptash",
    [string]$Tag = "latest"
)

$ErrorActionPreference = "Stop"

$root = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path

docker login
if ($LASTEXITCODE -ne 0) {
    throw "Docker Hub login failed."
}

$images = @(
    @{ Name = "campusfix-submit"; Dockerfile = "submit-app/dockerfile" },
    @{ Name = "campusfix-management"; Dockerfile = "management-app/dockerfile" },
    @{ Name = "campusfix-etl"; Dockerfile = "etl-app/dockerfile" }
)

foreach ($image in $images) {
    $target = "${Username}/$($image.Name):${Tag}"

    docker build --file (Join-Path $root $image.Dockerfile) --tag $target $root

    if ($LASTEXITCODE -ne 0) {
        throw "Docker build failed for $($image.Name)"
    }

    docker push $target

    if ($LASTEXITCODE -ne 0) {
        throw "Docker push failed for $($image.Name)"
    }
}

Write-Host "Successfully pushed CampusFix images to Docker Hub."