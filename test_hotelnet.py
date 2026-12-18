import csv
import io
import os
import tempfile
import unittest
from pathlib import Path

tmp=tempfile.TemporaryDirectory()
os.environ['HOTELNET_DB']=str(Path(tmp.name)/'test.sqlite3')
from app import app
from simulator import initial,route,assess,model


class HotelTests(unittest.TestCase):
    def setUp(self):
        self.client=app.test_client()
        self.d=initial()
        self.s=self.d['settings']
        self.rules=self.d['rules']
        self.assertEqual(self.client.post('/api/save',json={'data':self.d}).status_code,200)

    def test_routes(self):
        for a,b,ok in [(5,'net',True),(5,2,False),(5,3,False),(1,'net',True),(5,6,False)]:
            r=self.client.post('/api/packet',json={'packet':[a,b,'TCP',443]})
            self.assertEqual(r.json['result']['ok'],ok)

    def test_priority(self):
        self.rules.insert(0,['20','10','UDP',53,'allow'])
        self.assertTrue(route(self.s,self.rules,'20','10','UDP',53)[0])
        self.assertFalse(route(self.s,self.rules,'20','10','TCP',53)[0])
        self.assertEqual(assess(self.s,self.rules)[0],75)
        self.s['vlan']=False
        self.assertTrue(route(self.s,self.rules,'20','10','TCP',443)[0])
        self.assertFalse(route(self.s,[],'20','net','TCP',443)[0])

    def test_models(self):
        self.assertFalse(model(0,self.s,self.rules)[0])
        self.s.update(mode='WPA2',length=8,classes=1,rank=1500)
        self.assertTrue(model(0,self.s,self.rules)[0])
        self.s['limit']=1
        self.assertFalse(model(0,self.s,self.rules)[0])
        self.s.update(length=15,classes=4,limit=60)
        self.assertFalse(model(0,self.s,self.rules)[0])
        for i,key in [(2,'verify'),(3,'pmf'),(4,'isolate')]:
            for value in [True,False]:
                self.s[key]=value
                self.assertEqual(model(i,self.s,self.rules)[0],not value)

    def test_runs(self):
        r=self.client.post('/api/run',json={'scenario':-1}).json['runs'][:10]
        self.assertEqual(len(r),10)
        self.assertEqual(sum(x['success'] for x in r if x['phase']=='Қазір'),1)
        for row in r:
            self.assertTrue(row['machine']['CPU'])
            self.assertEqual(len(row['samples']),5)
            self.assertAlmostEqual(row['mean'],sum(row['samples'])/5,places=3)
            self.assertLessEqual(row['simulated'],10)
        self.assertIn(r[0]['batch'],self.client.get('/export/html').get_data(as_text=True))
        rows=list(csv.reader(io.StringIO(self.client.get('/export/csv').get_data(as_text=True)),delimiter=';'))
        self.assertGreaterEqual(len(rows),11)
        self.assertTrue(all(len(x)==len(rows[0]) for x in rows))

    def test_limits(self):
        self.s['limit']=0
        self.assertEqual(self.client.post('/api/save',json={'data':self.d}).status_code,400)
        self.s.update(limit=1,repeats=3,pmf=False)
        saved=self.client.post('/api/save',json={'data':self.d}).json
        self.assertTrue(saved['data']['settings']['pmf'])
        r=self.client.post('/api/run',json={'scenario':2}).json['runs'][0]
        self.assertEqual(len(r['samples']),3)
        self.assertEqual(r['simulated'],1)
        self.assertFalse(r['success'])


if __name__=='__main__':
    unittest.main()
