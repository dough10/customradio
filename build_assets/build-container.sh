#!/bin/bash

set -euo pipefail

VERSION=$(jq -r '.version' package.json)

if [ $? -ne 0 ] || [ -z "$VERSION" ]; then
  echo "Error: Unable to read version from package.json"
  exit 1
fi

if [ -z "$1" ]; then
  echo "Usage: $0 <image-name>"
  exit 1
fi
docker build --no-cache --platform linux/amd64 -t "$1:$VERSION" -t "$1:latest" .
docker push "$1:$VERSION" && docker push "$1:latest"
docker system prune -a --volumes