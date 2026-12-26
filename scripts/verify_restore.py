"""Check a live Cuevest backup against its original PostgreSQL snapshot."""
import subprocess as sp
import time


def verify():
    db = ["docker", "compose", "exec", "-T", "db"]
    # An anonymous volume belongs exclusively to this short-lived container.
    cid = sp.check_output([
        "docker", "run", "--rm", "--network", "none", "-d",
        "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "-e", "POSTGRES_USER=cuevest",
        "postgres:17", "postgres", "-c", "listen_addresses=",
    ], text=True).strip()
    replica = ["docker", "exec", "-i", cid]
    psql = ["psql", "-U", "cuevest", "-XqAt", "-v", "ON_ERROR_STOP=1"]
    try:
        for _ in range(90):
            if sp.run(replica + ["sh", "-c", 'test "$(cat /proc/1/comm)" = postgres && pg_isready -U cuevest'], stdout=sp.DEVNULL).returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("restore database unavailable")

        with sp.Popen(db + psql, stdin=sp.PIPE, stdout=sp.PIPE, text=True) as src:
            def query(sql):
                print(sql, file=src.stdin, flush=True)
                line = src.stdout.readline()
                if not line:
                    raise RuntimeError("snapshot query failed")
                return line.strip()

            snapshot = query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SELECT pg_export_snapshot();")
            tables = query("SELECT string_agg(quote_ident(tablename),',') FROM pg_tables WHERE schemaname='public';").split(',')
            counts = ["(SELECT count(*) FROM " + table + ")" for table in tables]
            # Compare actual edits, manual entries and peer overrides without logging content.
            for table, where in [('edits','true'), ('events',"src='직접 입력'"), ('overrides','true'),
                                 ('watchlists','true'), ('watched','true'), ('notes','true'),
                                 ('journal','true'), ('additions','true'), ('exits','true')]:
                counts.append(f"(SELECT md5(string_agg(t::text,',' ORDER BY t::text)) FROM {table} t WHERE {where})")
            check = 'SELECT ' + ','.join(counts) + ';'
            before = query(check)
            with sp.Popen(db + ["pg_dump", "-U", "cuevest", "-Fc", "--snapshot", snapshot, "cuevest"], stdout=sp.PIPE) as dump:
                sp.run(replica + ["pg_restore", "--exit-on-error", "-U", "cuevest", "-d", "cuevest"], stdin=dump.stdout, check=True)
                if dump.wait():
                    raise RuntimeError("dump failed")
            src.stdin.close()
            if src.wait():
                raise RuntimeError("snapshot closed unexpectedly")
        after = sp.check_output(replica + psql, input=check, text=True).strip()
        if before != after:
            raise RuntimeError("restored data mismatch")
        print("Verified", len(tables), "table counts and personal records")
    finally:
        sp.run(["docker", "stop", cid], check=True, stdout=sp.DEVNULL)


if __name__ == "__main__":
    verify()
