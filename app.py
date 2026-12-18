import csv
import io
import uuid
from flask import Flask,request,render_template,Response,abort
import db
from simulator import ATTACKS,BASE,validate,check,route,experiment,assess

app=Flask(__name__)
app.config.update(MAX_CONTENT_LENGTH=65536,TRUSTED_HOSTS=['127.0.0.1','localhost'])
db.init()


@app.after_request
def local(response):
    response.headers['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'"
    response.headers['Cache-Control']='no-store'
    return response


@app.get('/')
def home():
    return render_template('index.html',names=ATTACKS)


def snapshot(c,d):
    score,tips=assess(d['settings'],d['rules'])
    counts=dict(c.execute('SELECT kind,count(*) FROM events GROUP BY kind'))
    events=[dict(r) for r in c.execute('SELECT * FROM events ORDER BY id DESC LIMIT 120')]
    return dict(data=d,score=score,tips=tips,events=events,counts=counts,
                runs=db.runs(c,'LIMIT 100'),machine=db.machine())


@app.get('/api')
def state():
    with db.connect() as c:
        return snapshot(c,db.config(c))


@app.post('/api/<action>')
def change(action):
    if not request.is_json or request.headers.get('Sec-Fetch-Site')=='cross-site':
        abort(403)
    try:
        payload=request.get_json()
        with db.connect() as c:
            c.execute('BEGIN IMMEDIATE')
            d=db.config(c)
            result=None
            if action=='save':
                d=payload['data']
                validate(d)
                c.execute('UPDATE config SET data=?',(db.encode(d),))
                db.log(c,'info','Желі баптаулары жаңартылды')
            elif action=='packet':
                a,b,p,n=payload['packet']
                nodes={v['id']:v for v in d['devices']}
                check(a!=b and p in ('TCP','UDP') and type(n) is int and 1<=n<=65535)
                src=nodes[a]
                dst=nodes[b] if b!='net' else dict(vlan='net',name='Интернет')
                ok,why=route(d['settings'],d['rules'],str(src['vlan']),str(dst['vlan']),p,n)
                msg=f"{src['name']} → {dst['name']} · {p}/{n} · {why}"
                db.log(c,'ok' if ok else 'block',msg)
                result=dict(ok=ok,msg=msg)
            elif action=='run':
                i=payload['scenario']
                check(type(i) is int and -1<=i<len(ATTACKS))
                batch=uuid.uuid4().hex[:12]
                hardware=db.machine()
                s=d['settings']
                for j in (range(len(ATTACKS)) if i==-1 else [i]):
                    for phase,opts in [('Бұрын',{**s,**BASE}),('Қазір',s)]:
                        r=experiment(j,opts,d['rules'])
                        r.update(machine=hardware,devices=d['devices'])
                        c.execute('INSERT INTO runs(t,batch,phase,data) VALUES(?,?,?,?)',
                                  (db.now(),batch,phase,db.encode(r)))
                        db.log(c,'incident' if r['success'] else 'block',phase+' · '+r['name']+' · '+r['reason'])
            else:
                abort(404)
            return dict(snapshot(c,d),result=result)
    except (KeyError,ValueError,TypeError,IndexError,OverflowError):
        return {'error':'Параметрлерді тексеріңіз'},400


@app.get('/export/<fmt>')
def export(fmt):
    with db.connect() as c:
        rows=db.runs(c)
        d=db.config(c)
    if fmt=='html':
        content=render_template('report.html',rows=rows,t=db.now(),assessment=assess(d['settings'],d['rules']))
        mime='text/html'
    elif fmt=='csv':
        buf=io.StringIO(newline='')
        writer=csv.writer(buf,delimiter=';')
        writer.writerow(['№','Уақыт','Топ','Кезең','Сценарий','Нәтиже','Себеп','Индекс','Болжам (с)',
                         'Модель (с)','Орташа (мкс)','Өлшемдер (мкс)','Жабдық','Баптау','ACL','Құрылғылар','Ұсыныс'])
        for r in rows:
            writer.writerow([r[k] for k in ('id','t','batch','phase','name')]+[
                'Сәтті' if r['success'] else 'Бұғатталды',r['reason'],r['score'],r['estimate'],
                r['simulated'],r['mean']]+[db.encode(r[k]) for k in
                ('samples','machine','settings','rules','devices','tips')])
        content='\ufeff'+buf.getvalue()
        mime='text/csv'
    else:
        abort(404)
    return Response(content,mimetype=mime,headers={'Content-Disposition':f'attachment; filename=HotelNet.{fmt}'})


if __name__=='__main__':
    app.run(host='127.0.0.1',port=5050,debug=False)

