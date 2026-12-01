#!/bin/sh
set -eu

log=$(mktemp)
trap 'rm -f "$log"' EXIT

attempt=1
while :; do
    if mvn --batch-mode --no-transfer-progress "$@" >"$log" 2>&1; then
        cat "$log"
        exit 0
    else
        status=$?
    fi
    cat "$log" >&2

    if [ "$attempt" -eq 3 ] || ! grep -q 'status code: 429' "$log"; then
        exit "$status"
    fi

    if [ "$attempt" -eq 1 ]; then
        delay=5
        # Recheck artifacts Maven recorded as unavailable on the first attempt.
        set -- --update-snapshots "$@"
    else
        delay=15
    fi
    printf 'Maven download was rate limited. Retrying in %s seconds.\n' "$delay" >&2
    sleep "$delay"
    attempt=$((attempt + 1))
done
