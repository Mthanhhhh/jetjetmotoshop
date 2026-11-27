from pathlib import Path
import json,secrets,subprocess,os,sys
sys.stdout.reconfigure(encoding='utf-8')
root=Path(__file__).resolve().parents[3]
runtime=root/'.runtime';runtime.mkdir(exist_ok=True)
envfile=root/'.env'
if envfile.exists():raise SystemExit('Existing .env must be reviewed; refusing to overwrite.')
if (runtime/'pgdata/PG_VERSION').exists():raise SystemExit('Existing database detected; refusing to replace its configuration.')
credentials={'databaseUsername':'motoshop','databasePassword':secrets.token_urlsafe(24),'postgresPassword':secrets.token_urlsafe(24),'jwtSecret':secrets.token_urlsafe(64),'sellerUsername':'seller','sellerPassword':secrets.token_urlsafe(12),'customerUsername':'customer','customerPassword':secrets.token_urlsafe(12)}
(runtime/'credentials.json').write_text(json.dumps(credentials,indent=2),encoding='utf-8')
envfile.write_text('\n'.join(['SPRING_PROFILES_ACTIVE=local','DB_URL=jdbc:postgresql://127.0.0.1:5432/motoshop','DB_USERNAME=motoshop','DB_PASSWORD='+credentials['databasePassword'],'MONGODB_URI=mongodb://127.0.0.1:27017/motoshop','JWT_SECRET='+credentials['jwtSecret'],'VECTOR_ENABLED=false','EMBEDDING_PROVIDER=none','SEED_DEMO_USERS=false','SEED_DEMO_TRACKING=false','COOKIE_SECURE=false','CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173'])+'\n',encoding='utf-8')
pwfile=runtime/'postgres-password.txt';pwfile.write_text(credentials['postgresPassword'],encoding='ascii')
pgbin=runtime/'postgres/Library/bin'
env=os.environ.copy();env['PATH']=str(pgbin)+';'+str(runtime/'postgres/Library')+';'+env['PATH']
pgdata=runtime/'pgdata'
subprocess.run([str(pgbin/'initdb.exe'),'-D',str(pgdata),'-U','postgres','--auth=scram-sha-256','--pwfile='+str(pwfile),'-E','UTF8','--locale=C'],env=env,check=True,stdout=(runtime/'postgres-init.log').open('w'),stderr=subprocess.STDOUT)
subprocess.run([str(pgbin/'pg_ctl.exe'),'-D',str(pgdata),'-l',str(runtime/'postgres.log'),'-o','-h 127.0.0.1 -p 5432','-w','start'],env=env,check=True,stdout=subprocess.DEVNULL)
env['PGPASSWORD']=credentials['postgresPassword']
sql="CREATE ROLE motoshop LOGIN PASSWORD '"+credentials['databasePassword']+"';\nCREATE DATABASE motoshop OWNER motoshop;\n"
subprocess.run([str(pgbin/'psql.exe'),'-h','127.0.0.1','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],input=sql,text=True,env=env,check=True,stdout=subprocess.DEVNULL)
# Installing vector needs the cluster owner; migrations and tables run as the application owner.
subprocess.run([str(pgbin/'psql.exe'),'-h','127.0.0.1','-U','postgres','-d','motoshop','-v','ON_ERROR_STOP=1','-c','CREATE EXTENSION IF NOT EXISTS vector;'],env=env,check=True,stdout=subprocess.DEVNULL)
pwfile.unlink()
print('Native PostgreSQL initialized on 127.0.0.1:5432; persistent database motoshop created; credentials stored locally.')

