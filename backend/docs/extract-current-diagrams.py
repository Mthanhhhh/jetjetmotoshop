"""Extract persistent domain classes and actual PostgreSQL schema, without changing data."""
import json,re,subprocess,os
from pathlib import Path
root=Path(__file__).resolve().parents[2];out=root/'backend/docs';java=root/'backend/src/main/java/vn/motoshop'
models={}
for directory,kind in [('entity','SQL'),('document','MongoDB')]:
 for file in (java/directory).glob('*.java'):
  source=file.read_text(encoding='utf-8')
  if not re.search(r'@Entity\b|@Document\(',source):continue
  name=file.stem;table=re.search(r'@Table\(name\s*=\s*"([^"]+)"',source)if kind=='SQL'else re.search(r'@Document\("([^"]+)"',source)
  fields=[]
  for m in re.finditer(r'private\s+(?!static)([\w.]+(?:<[^;=]+?>)?)\s+(\w+)\s*(?:=[^;]*)?;',source):
   fields.append([m[1].replace('java.util.',''),m[2]])
  models[name]={'name':name,'table':table[1],'kind':kind,'fields':fields,'source':str(file.relative_to(root)).replace('\\','/')}
credentials=json.loads((root/'.runtime/credentials.json').read_text(encoding='utf-8'));env=os.environ.copy();env['PGPASSWORD']=credentials['databasePassword']
query="""SELECT json_build_object(
'columns',(SELECT json_agg(row_to_json(x)) FROM (SELECT table_name,column_name,data_type,udt_name,is_nullable,ordinal_position FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name,ordinal_position)x),
'constraints',(SELECT json_agg(row_to_json(x)) FROM (SELECT t.relname AS table_name,c.conname,c.contype,pg_get_constraintdef(c.oid) AS definition,ft.relname AS target_table,ARRAY(SELECT a.attname FROM unnest(c.conkey)WITH ORDINALITY k(n,pos) JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.n ORDER BY pos) AS columns FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace LEFT JOIN pg_class ft ON ft.oid=c.confrelid WHERE n.nspname='public' ORDER BY t.relname,c.conname)x));"""
result=subprocess.run([str(root/'.runtime/postgres/Library/bin/psql.exe'),'-h','127.0.0.1','-U',credentials['databaseUsername'],'-d','motoshop','-At','-c',query],env=env,capture_output=True,text=True,encoding='utf-8',check=True)
schema=json.loads(result.stdout)
tables={}
for col in schema['columns']:tables.setdefault(col['table_name'],{'columns':[],'constraints':[]})['columns'].append(col)
for co in schema['constraints']:tables[co['table_name']]['constraints'].append(co)
data={'models':models,'tables':tables}
(out/'current-diagram-model.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('Extracted',sum(m['kind']=='SQL'for m in models.values()),'entities,',sum(m['kind']=='MongoDB'for m in models.values()),'documents,',len(tables),'SQL tables,',sum(c['contype']=='f'for c in schema['constraints']),'foreign keys')
