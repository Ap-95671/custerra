#!/usr/bin/env python3
"""Disposable combined-demo runtime rehearsal for hosted CI, using synthetic data.

No production credentials or resources. Only this run's containers/networks/volume
are removed. All provider URLs point to an unreachable local port; no polling/push.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import time
import urllib.error
import urllib.request

spec = importlib.util.spec_from_file_location('container_fixture', Path(__file__).with_name('verify-container-replacement.py'))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', required=True)
    parser.add_argument('--report', type=Path, required=True)
    parser.add_argument('--memory-mib', type=int, choices=(512, 2048), default=2048)
    parser.add_argument('--cpus', type=float, default=1)
    parser.add_argument('--readiness-seconds', type=int, default=120)
    args = parser.parse_args()
    if not 0.1 <= args.cpus <= 1:
        raise ValueError('Keep the controlled rehearsal within its declared CPU budget.')
    if not 15 <= args.readiness_seconds <= 300:
        parser.error('the readiness deadline must be between 15 and 300 seconds')
    prefix = 'custerra-phase27-ci-' + secrets.token_hex(5)
    internal, edge, volume, database, demo = [prefix + suffix for suffix in ('-internal', '-edge', '-data', '-db', '-app')]
    password = secrets.token_urlsafe(24)
    port = fixture.port()
    base = f'http://127.0.0.1:{port}'
    containers, networks = [], []
    created_volume = False
    args.report.parent.mkdir(parents=True, exist_ok=True)
    report = {'scope': 'DISPOSABLE_COMBINED_DEMO_SYNTHETIC_ONLY', 'memoryLimitMiB': args.memory_mib,
              'cpuLimit': args.cpus, 'readinessDeadlineSeconds': args.readiness_seconds,
              'startedReadiness': False, 'samples': [], 'productionAcceptance': False}

    def sample(phase):
        try:
            values = fixture.docker('exec', demo, 'sh', '-c',
                                    'cat /sys/fs/cgroup/memory.current /sys/fs/cgroup/memory.peak '
                                    '/sys/fs/cgroup/memory.events /sys/fs/cgroup/cpu.stat')
        except RuntimeError:
            return
        current, peak, *counters = values.splitlines()
        report['samples'].append({'phase': phase, 'memoryBytes': int(current), 'peakMemoryBytes': int(peak),
                                  **{key: int(value) for key, value in map(str.split, counters)}})

    def ready(phase):
        started = time.monotonic()
        sample_at = started
        while time.monotonic() - started < args.readiness_seconds:
            if time.monotonic() >= sample_at:
                sample(phase)
                sample_at = time.monotonic() + 5
            if fixture.docker('inspect', '--format', '{{.State.Running}}', demo) != 'true':
                raise RuntimeError(f'Combined demo exited during {phase} readiness.')
            try:
                with urllib.request.urlopen(base + '/health', timeout=2) as response:
                    if json.load(response)['status'] == 'UP':
                        sample(phase)
                        return round(time.monotonic() - started, 3)
            except (OSError, ValueError, KeyError):
                pass
            time.sleep(1)
        raise RuntimeError(f'Combined-demo {phase} readiness deadline exceeded.')

    def sql(query):
        return fixture.docker('exec', database, 'psql', '-U', 'custerra', '-d', 'custerra_ci_test', '-tA', '-c', query)

    def start_demo():
        constrained_options = [
            '-e', 'JAVA_TOOL_OPTIONS=-Xms48m -Xmx144m -XX:MaxMetaspaceSize=128m '
                  '-XX:ReservedCodeCacheSize=32m -XX:MaxDirectMemorySize=32m -Xss512k '
                  '-XX:ActiveProcessorCount=1 -XX:+UseSerialGC -XX:TieredStopAtLevel=1',
            '-e', 'NODE_OPTIONS=--max-old-space-size=72 --max-semi-space-size=4',
        ] if args.memory_mib == 512 else []
        fixture.docker('run', '-d', '--name', demo, '--network', edge,
            '--memory', f'{args.memory_mib}m', '--cpus', str(args.cpus),
            '-p', f'127.0.0.1:{port}:10000', '-e', 'DB_URL=jdbc:postgresql://db:5432/custerra_ci_test',
            '-e', 'DB_USERNAME=custerra', '-e', 'DB_PASSWORD=' + password, '-e', 'OPS_TOKEN=' + secrets.token_urlsafe(32),
            '-e', 'CORS_ALLOWED_ORIGINS=' + base, '-e', 'MONITORING_ENABLED=false', '-e', 'NOTIFICATIONS_ENABLED=false',
            '-e', 'GDACS_ENABLED=false', '-e', 'FIRMS_MAP_KEY=', '-e', 'CUSTERRA_NHC_ENABLED=false',
            '-e', 'CUSTERRA_ORGANIZATION_TRAVEL_ENABLED=false',
            '-e', 'USGS_QUERY_URL=https://127.0.0.1:9/query', '-e', 'OPEN_METEO_URL=https://127.0.0.1:9/weather',
            '-e', 'GEOCODING_URL=https://127.0.0.1:9/search', '-e', 'ROUTING_URL=https://127.0.0.1:9/route',
            *constrained_options, args.image)
        fixture.docker('network', 'connect', internal, demo)

    def inventory():
        tables = sql("select tablename from pg_tables where schemaname='public' order by tablename").splitlines()
        return {table: sql('select md5(coalesce(string_agg(row_to_json(t)::text,chr(10) order by row_to_json(t)::text),\'\')) from public."' + table.replace('"', '""') + '" t') for table in tables}

    try:
        fixture.docker('network', 'create', '--internal', internal); networks.append(internal)
        fixture.docker('network', 'create', edge); networks.append(edge)
        fixture.docker('volume', 'create', volume); created_volume = True
        fixture.docker('run', '-d', '--name', database, '--network', internal, '--network-alias', 'db',
            '-e', 'POSTGRES_USER=custerra', '-e', 'POSTGRES_DB=custerra_ci_test', '-e', 'POSTGRES_PASSWORD=' + password,
            '-v', volume + ':/var/lib/postgresql/data', 'postgres:17'); containers.append(database)
        for _ in range(60):
            try:
                sql('select 1'); break
            except RuntimeError:
                time.sleep(1)
        else:
            raise RuntimeError('Synthetic database startup timed out.')
        containers.append(demo); start_demo()
        report['initialReadinessSeconds'] = ready('initial')
        report['startedReadiness'] = True
        smoke = subprocess.run([sys.executable, str(Path(__file__).with_name('verify-local-deployment.py'))],
            env=os.environ | {'CUSTERRA_SMOKE_BASE_URL': base, 'CUSTERRA_SMOKE_READINESS_URL': base + '/health'},
            capture_output=True, text=True, timeout=150)
        if smoke.returncode:
            raise RuntimeError('Combined-demo HTTP/security smoke failed.')
        before = inventory()
        outage_start = time.monotonic()
        fixture.docker('stop', '--time', '35', database)
        try:
            urllib.request.urlopen(base + '/health', timeout=6)
            raise AssertionError('Readiness concealed database outage.')
        except urllib.error.HTTPError as error:
            assert error.code == 503 and json.load(error) == {'status': 'DOWN'}
        fixture.docker('start', database)
        ready('database recovery')
        database_recovery = time.monotonic() - outage_start
        replacement_start = time.monotonic()
        fixture.docker('stop', '--time', '35', demo)
        fixture.docker('rm', demo)
        start_demo()
        ready('replacement')
        replacement_seconds = time.monotonic() - replacement_start
        assert inventory() == before
        assert sql('select count(*) from flyway_schema_history where success') == str(fixture.expected_migration_count())
        assert all(row.get('oom_kill', 0) == 0 for row in report['samples'])
        report.update({'outcome': 'PASS', 'migrations': fixture.expected_migration_count(), 'httpSessionCsrfProxyAndB2b': 'PASS',
            'databaseOutageReadiness503': True, 'databaseStopToRecoverySeconds': round(database_recovery, 3),
            'combinedReplacementRecoverySeconds': round(replacement_seconds, 3), 'allTableDigestsUnchanged': True,
            'observedRowLoss': 0, 'outOfMemoryKilled': fixture.docker('inspect', '--format', '{{.State.OOMKilled}}', demo) == 'true',
            'memoryUsageOneSnapshot': fixture.docker('stats', '--no-stream', '--format', '{{.MemUsage}}', demo),
            'imageId': fixture.docker('image', 'inspect', '--format', '{{.Id}}', args.image),
            'publicProviderRequests': 0, 'realPushSent': False})
    except Exception as failure:
        report.update({'outcome': 'FAIL', 'failure': str(failure) if isinstance(failure, RuntimeError) else type(failure).__name__})
        try:
            report['exitCode'] = int(fixture.docker('inspect', '--format', '{{.State.ExitCode}}', demo))
            report['outOfMemoryKilled'] = fixture.docker('inspect', '--format', '{{.State.OOMKilled}}', demo) == 'true'
        except RuntimeError:
            pass
        raise
    finally:
        if demo in containers:
            log_file = args.report.parent / 'synthetic-demo-runtime.log'
            try:
                logs = subprocess.run(['docker', 'logs', '--timestamps', demo], capture_output=True, text=True, timeout=30)
                log_file.write_text(logs.stdout + logs.stderr)
            except subprocess.TimeoutExpired:
                log_file.write_text('Docker log collection exceeded 30 seconds.\n')
                report['logCollectionTimedOut'] = True
        args.report.write_text(json.dumps(report, indent=2) + '\n')
        print(json.dumps({key: value for key, value in report.items() if key != 'samples'}))
        for name in reversed(containers):
            subprocess.run(['docker', 'rm', '-f', name], capture_output=True, timeout=45)
        if created_volume:
            subprocess.run(['docker', 'volume', 'rm', volume], capture_output=True, timeout=30)
        for name in reversed(networks):
            subprocess.run(['docker', 'network', 'rm', name], capture_output=True, timeout=30)


if __name__ == '__main__':
    main()
