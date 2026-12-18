import ctypes
from contextlib import contextmanager,closing
import json
import os
import platform
import sqlite3
import sys
from importlib.metadata import version
from pathlib import Path
from datetime import datetime
from simulator import initial

PATH=Path(os.environ.get('HOTELNET_DB',Path(__file__).with_name('hotelnet.sqlite3')))


def encode(x):
    return json.dumps(x,ensure_ascii=False,allow_nan=False)


def machine():
    cpu=platform.processor() or platform.machine()
    ram=physical=None
    logical=os.cpu_count()
    try:
        if sys.platform=='win32':
            import winreg
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE,
                    r'HARDWARE\DESCRIPTION\System\CentralProcessor\0') as key:
                cpu=winreg.QueryValueEx(key,'ProcessorNameString')[0].strip()
            kernel=ctypes.windll.kernel32
            buf=(ctypes.c_ulonglong*8)()
            buf[0]=64
            if kernel.GlobalMemoryStatusEx(ctypes.byref(buf)):
                ram=buf[1]
            size=ctypes.c_ulong()
            fn=kernel.GetLogicalProcessorInformationEx
            fn(0,None,ctypes.byref(size))
            records=ctypes.create_string_buffer(size.value)
            if fn(0,records,ctypes.byref(size)):
                offset=physical=0
                while offset<size.value:
                    step=ctypes.c_ulong.from_buffer(records,offset+4).value
                    if not step:
                        break
                    physical+=1
                    offset+=step
        elif sys.platform=='darwin':
            import subprocess
            def read(key):
                return subprocess.check_output(['sysctl','-n',key],text=True).strip()
            ram=int(read('hw.memsize'))
            physical=int(read('hw.physicalcpu'))
            cpu=read('machdep.cpu.brand_string')
        else:
            ram=os.sysconf('SC_PAGE_SIZE')*os.sysconf('SC_PHYS_PAGES')
            cores=set()
            for block in Path('/proc/cpuinfo').read_text().split('\n\n'):
                fields={k.strip():v.strip() for k,v in (line.split(':',1)
                        for line in block.splitlines() if ':' in line)}
                cpu=fields.get('model name',cpu)
                if 'core id' in fields:
                    cores.add((fields.get('physical id'),fields['core id']))
            physical=len(cores) or None
    except (OSError,ValueError,AttributeError):
        pass
    return {'CPU':cpu,'Ядро':physical or '—','Ағын':logical,'RAM GiB':round(ram/2**30,2) if ram else '—',
            'ОЖ':platform.system()+' '+platform.release(),'Python':platform.python_version(),
            'SQLite':sqlite3.sqlite_version,'Chart.js':'4.4.9',
            **{p:version(p) for p in ['Flask','Werkzeug','Jinja2','MarkupSafe','click','blinker','itsdangerous']}}


@contextmanager
def connect():
    with closing(sqlite3.connect(PATH,timeout=10)) as con:
        con.row_factory=sqlite3.Row
        with con:
            yield con


def now():
    return datetime.now().astimezone().isoformat(timespec='seconds')


def log(con,kind,msg):
    con.execute('INSERT INTO events(t,kind,msg) VALUES(?,?,?)',(now(),kind,msg))


def init():
    with connect() as c:
        c.executescript("""
        CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY,data TEXT);
        CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,t TEXT,kind TEXT,msg TEXT);
        CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY,t TEXT,batch TEXT,phase TEXT,data TEXT);
        """)
        if c.execute('INSERT OR IGNORE INTO config VALUES(1,?)',(encode(initial()),)).rowcount:
            log(c,'info','Желі іске қосылды · 8 құрылғы')


def config(c):
    return json.loads(c.execute('SELECT data FROM config').fetchone()[0])


def runs(c,limit=''):
    return [dict(id=r['id'],t=r['t'],batch=r['batch'],phase=r['phase'],**json.loads(r['data']))
            for r in c.execute('SELECT * FROM runs ORDER BY id DESC '+limit)]

