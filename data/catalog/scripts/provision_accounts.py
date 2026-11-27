import json,os,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(root/'.runtime/python'));import bcrypt
sys.stdout.reconfigure(encoding='utf-8')
c=json.loads((root/'.runtime/credentials.json').read_text(encoding='utf-8'))
pgbin=root/'.runtime/postgres/Library/bin'
env=os.environ.copy();env['PATH']=str(pgbin)+';'+env['PATH'];env['PGPASSWORD']=c['databasePassword']
def sql(text):
 r=subprocess.run([str(pgbin/'psql.exe'),'-h','127.0.0.1','-U',c['databaseUsername'],'-d','motoshop','-v','ON_ERROR_STOP=1','-At'],input=text,text=True,encoding='utf-8',env=env,capture_output=True)
 if r.returncode:raise RuntimeError(r.stderr)
 return r.stdout.strip()
def q(s):return "'"+str(s).replace("'","''")+"'"
for kind,role,full in [('seller','ROLE_SELLER','Quản lý MotoShop'),('customer','ROLE_CUSTOMER','Khách chạy thử')]:
 name=c[kind+'Username'];password=c[kind+'Password']
 hashed=bcrypt.hashpw(password.encode(),bcrypt.gensalt(rounds=12)).decode()
 sql('INSERT INTO users(username,email,password_hash,full_name,role,enabled) VALUES('+','.join(map(q,[name,name+'@motoshop.example',hashed,full,role]))+',true) ON CONFLICT(username) DO NOTHING;')
print('Seller and customer accounts provisioned (passwords kept in .runtime/credentials.json).')

