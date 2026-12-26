import re,sys,collections
g=collections.defaultdict(lambda:[0,0]); src=collections.Counter()
pk=[('JDK',r'(java|javax\.(?!servlet|portlet|persistence|xml\.bind)|jdk|sun|com\.sun)\.'),('Tomcat',r'(org\.apache\.(catalina|coyote|tomcat|juli|jasper|naming|el)|jakarta\.(servlet|el|websocket))'),('uPortal',r'org\.apereo\.portal\.|org\.jasig\.portal\.'),('portlets',r'(org\.jasig\.|org\.apereo\.|org\.esupportail|edu\.)'),('Spring',r'org\.springframework'),('Hibernate',r'org\.hibernate')]
for l in open(sys.argv[1],errors='replace'):
    m=re.search(r'\] (\S+) source: (.*)',l)
    if not m: continue
    c,s=m[1],m[2]; k=next((n for n,p in pk if re.match(p,c)),'other libraries'); sh='shared objects' in s
    if 'Lambda' in c or '$$' in c or 'LambdaForm' in c: k='generated'
    g[k][sh]+=1; src['cache' if sh else 'rest']+=1
print(sys.argv[2],dict(src))
for k,(a,b) in g.items(): print('  %-16s %6d loaded, %6d from cache (%d%%)'%(k,a+b,b,100*b/(a+b)))
