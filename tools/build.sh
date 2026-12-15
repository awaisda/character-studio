#!/bin/sh
# Reference picture -> new character. usage: sh tools/build.sh <image> <id> "<Name>" [from=zara]
exec python "$(dirname "$0")/build.py" "$@"
