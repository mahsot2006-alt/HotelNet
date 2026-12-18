"""Deterministic teaching models. No radio, capture or credential operations."""
import math
from time import perf_counter_ns

NAMES = ['Қабылдау', 'Бухгалтерия', 'Камера', 'POS-терминал',
         'Телефон 1', 'Ноутбук 1', 'Телефон 2', 'Ноутбук 2']
KINDS = ['pc','pc','camera','pos','phone','laptop','phone','laptop']
ATTACKS = ['PSK бағасы', 'Ішкі желіге кіру', 'Жалған нүкте', 'Deauth', 'ARP алдау']
DEFAULT = dict(vlan=True, mode='WPA3', length=14, classes=3, isolate=True,
               pmf=True, verify=False, limit=10, repeats=5, signal=75, frames=5,
               port=443, rank=500, arp=4)
BASE = dict(vlan=False, mode='WPA2', length=8, classes=1,
            isolate=False, pmf=False, verify=False)


def initial():
    devices = [dict(id=i+1, name=n, kind=KINDS[i], vlan=10 if i<4 else 20,
                    x=0.125+0.25*(i%4), y=0.55) for i,n in enumerate(NAMES)]
    return dict(settings=DEFAULT.copy(), devices=devices, rules=[
        ['20','10','*',0,'deny'], ['10','20','*',0,'deny'],
        ['20','net','*',0,'allow'], ['10','net','*',0,'allow']])


def check(value):
    if not value:
        raise ValueError('Жарамсыз параметр')


def validate(data):
    s = data['settings']
    check(set(s)==set(DEFAULT) and s['mode'] in ('WPA2','WPA3','WPA2/WPA3'))
    for k,v in DEFAULT.items():
        check(type(s[k]) is type(v))
    for key,low,high in [('length',8,63),('classes',1,4),('limit',1,60),
                         ('repeats',2,30),('signal',0,100),('frames',1,50),
                         ('port',1,65535),('rank',1,50000),('arp',1,50)]:
        check(low<=s[key]<=high)
    if s['mode']=='WPA3':
        s['pmf']=True
    devices=data['devices']
    check(1<=len(devices)<=30 and len({d['id'] for d in devices})==len(devices))
    for d in devices:
        check(type(d['id']) is int and 1<=d['id']<=240 and d['vlan'] in (10,20))
        check(isinstance(d['name'],str) and 1<=len(d['name'].strip())<=25)
        check(d['kind'] in KINDS and 0<=d['x']<=1 and 0<=d['y']<=1)
    check(len(data['rules'])<=80)
    for a,b,p,n,e in data['rules']:
        check(a in ('10','20','*') and b in ('10','20','net','*')
              and p in ('TCP','UDP','*') and type(n) is int and 0<=n<=65535
              and e in ('allow','deny'))


def route(s,rules,a,b,proto,port):
    if b!='net' and (not s['vlan'] or a==b):
        if a==b=='20' and s['isolate']:
            return False,'Қонақ клиенттері оқшауланған'
        return True,'Бір жергілікті желі · ACL қолданылмайды'
    for i,(src,dst,p,n,action) in enumerate(rules,1):
        if src in ('*',a) and dst in ('*',b) and p in ('*',proto) and n in (0,port):
            return action=='allow',f'ACL №{i} · '+('рұқсат' if action=='allow' else 'тыйым')
    return False,'ACL · әдепкі тыйым'


def assess(s,rules):
    # Test all equivalence classes of ports for both protocols and directions.
    ports={r[3] for r in rules if r[3]}
    ports.add(next(n for n in range(1,82) if n not in ports))
    safe=s['vlan'] and not any(route(s,rules,a,b,p,n)[0]
        for a,b in [('10','20'),('20','10')] for p in ('TCP','UDP') for n in ports)
    strong=s['length']>=14 and s['classes']>=3
    score=(20*s['vlan']+20*safe+15*s['isolate']+15*s['pmf']+5*s['verify']
           +{'WPA3':15,'WPA2/WPA3':7,'WPA2':0}[s['mode']]+(10 if strong else 0))
    tips=[msg for ok,msg in [
        (s['vlan'],'Қызметкерлер мен қонақтарды бөлек VLAN желілеріне бөліңіз.'),
        (safe,'ACL арқылы екі бағыттағы сегментаралық қатынасты шектеңіз.'),
        (s['isolate'],'Қонақ құрылғыларын бір-бірінен оқшаулаңыз.'),
        (s['pmf'],'PMF қорғанысын міндетті етіңіз.'),
        (s['verify'],'Желі профилін және кіру нүктесінің түпнұсқалығын тексеріңіз.'),
        (s['mode']=='WPA3','Үйлесімді құрылғыларды тек WPA3 режиміне көшіріңіз.'),
        (strong,'Кемінде 14 таңбалы кездейсоқ құпиясөз таңдаңыз.'),
        (all(route(s,rules,a,'net','TCP',443)[0] for a in ('10','20')),
         'Интернетке HTTPS қатынасының ережелерін тексеріңіз.')] if not ok]
    return score,tips or ['Журналды бақылап, баптауларды нақты жабдықта тексеріңіз.']


def model(i,s,rules):
    if i==0:
        if s['mode']=='WPA3':
            return False,None,'SAE кезінде пассивті жазба офлайн тексеруге жеткіліксіз.'
        weak=s['classes']==1 and s['length']<=9
        seconds=(s['rank'] if weak else [0,10,36,62,94][s['classes']]**s['length']/2)/1000
        note='Таныс үлгінің шартты орны' if weak else 'Біркелкі кездейсоқ таңдау, орташа баға'
        return seconds<=s['limit'],seconds,f'{note} · {seconds:.3g} с, шек {s["limit"]} с. PSK тармағы.'
    if i==1:
        ok,why=route(s,rules,'20','10','TCP',s['port'])
        return ok,None,f'TCP/{s["port"]} · {why}'
    if i==2:
        ok=s['signal']>50 and not s['verify']
        return ok,None,('Профиль тексерілді.' if s['verify'] else
            'Клиент жалған SSID таңдады.' if ok else 'Негізгі сигнал басым.')+' PMF нүктені растамайды. Бұл тек желіні таңдау.'
    if i==3:
        return not s['pmf'],None,f'{s["frames"]} жалған кадр · '+(
            'PMF қосылған сессия кадрларды қабылдамады.' if s['pmf'] else 'PMF жоқ, байланыс үзілді.')
    return not s['isolate'],None,f'{s["arp"]} ARP хабарламасы · '+(
        'Клиенттер арасындағы тікелей байланыс жабық.' if s['isolate'] else
        'Бір сегменттегі екі қонақ арасында ARP тексерісі жоқ.')


def experiment(i,s,rules):
    score,tips=assess(s,rules)
    samples=[]
    # Independent virtual clock for each run. Fixed durations are teaching assumptions.
    duration=[0,0.2,2.0,0.1,0.3][i]
    for _ in range(s['repeats']):
        start=perf_counter_ns()
        ok,estimate,reason=model(i,s,rules)
        if i and duration>s['limit']:
            ok=False
            reason='Модель уақыты таусылды. Бұл қорғаныстың тиімділігін дәлелдемейді.'
        if i==0 and estimate is not None and not ok:
            reason+=' Уақыт шегі аяқталды.'
        samples.append((perf_counter_ns()-start)/1000)
    return dict(name=ATTACKS[i],success=ok,estimate=estimate,reason=reason,
                simulated=min(estimate or duration,s['limit']),samples=samples,
                mean=round(math.fsum(samples)/len(samples),4),score=score,tips=tips,
                settings=s,rules=rules)

