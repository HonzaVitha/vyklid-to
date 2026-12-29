// g++ -O3 tools/roads.cpp -o /tmp/roads && /tmp/roads /tmp/ways > /tmp/road.bin
#include<bits/stdc++.h>
using namespace std;
struct P{int64_t id;int x,y;};
struct Edge{int to,len,flags;};
struct V{int x,y;vector<Edge> edges;};
vector<V> vs;
void put(int n){unsigned v=n;while(v>=128){putchar(128|(v&127));v>>=7;}putchar(v);}
void delta(int d){put(d<0?-2*d-1:2*d);}
int main(int argc,char**argv){
 ifstream in(argv[1],ios::binary);P p,last{};
 unordered_map<int64_t,int> freq;
 while(in.read((char*)&p,sizeof p))if(p.id)freq[p.id]--;
 in.clear();in.seekg(0);
 auto vertex=[&](P pt){
  auto& v=freq[pt.id];if(v<0){v=vs.size();vs.push_back({pt.x,pt.y,{}});}return v;
 };
 double dist=0;int prev=-1,speed=0,flags=0;
 auto join=[&](P pt){
  int dest=vertex(pt);
  if(prev>=0&&dest!=prev)vs[prev].edges.push_back({dest,max(1,int(round(dist))),speed*4+flags});
  prev=dest;dist=0;
 };
 while(in.read((char*)&p,sizeof p)){
  if(!p.id){if(dist>0)join(last);prev=-1;speed=p.x;flags=p.y;continue;}
  if(prev>=0)dist+=hypot(p.x-last.x,p.y-last.y);
  if(prev<0||freq[p.id]!=-1||dist>=(speed<45?135:650))join(p);
  last=p;
 }
 if(dist>0)join(last);
 vector<int> ord(vs.size()),ix(vs.size());iota(ord.begin(),ord.end(),0);
 auto key=[](int i){auto& v=vs[i];return make_tuple(v.x/1500,v.y/1500,v.x,v.y);};
 sort(ord.begin(),ord.end(),[&](int a,int b){return key(a)<key(b);});
 for(int i=0;i<ord.size();++i)ix[ord[i]]=i;
 int x=0,y=0,E=0;for(auto& v:vs)for(auto& e:v.edges)E+=(e.flags&1)?1:2;
 put(ord.size());put(E);
 for(int i:ord){
  auto& v=vs[i];int a=v.x/5,b=v.y/5;
  delta(a-x);delta(b-y);x=a;y=b;put(v.edges.size());
  for(auto e:v.edges){delta(ix[e.to]-ix[i]);put(e.len);put(e.flags);}
 }
 cerr<<vs.size()<<" vertices, "<<E<<" arcs\n";
}
