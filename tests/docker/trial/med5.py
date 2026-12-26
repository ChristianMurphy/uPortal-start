import re,sys,collections
d=collections.OrderedDict()
for l in open(sys.argv[1]):
    m=re.search(r'(\w+) (\d) ([\d.]+) ([\d.-]+) login ([\d.-]+) cpu ([\d.]+) rss (\d+)',l)
    if m: d.setdefault((m[2],m[1]),[]).append([float(x) for x in m.groups()[2:]])
import statistics as s
for k in sorted(d):
    v=d[k]; print(*k,'n=%d'%len(v),' '.join('%s %.1f (%.1f-%.1f)'%(n,s.median(c),min(c),max(c)) for n,c in zip(('health','guest','login','cpu','rss'),zip(*v))))
