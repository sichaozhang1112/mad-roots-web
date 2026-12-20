// 将原版牌图、棋盘和浏览器代码打包，双击即可离线开局。
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'docs');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const binary=f=>fs.readFileSync(path.join(root,f)).toString('base64');
const data=f=>'data:'+(f.endsWith('.woff2')?'font/woff2':'image/webp')+';base64,'+binary(f);
const styles=new Set();
const css=read('style.css').replace(/url\((assets\/[\w./]+)\)/g,(_,f)=>{
  styles.add(f);
  return 'url('+data(f)+')';
});
const library={};
for(const file of fs.readdirSync(path.join(root,'assets'),{recursive:true})) {
  const name=file.replaceAll('\\','/');
  if(!name.endsWith('.webp') || styles.has('assets/'+name)) continue;
  library['assets/'+name]=binary('assets/'+name);
}
const resolver=`const pictures=${JSON.stringify(library)};
  const urls={};
  function file(path) {
    if(!urls[path]) {
      const bytes=Uint8Array.from(atob(pictures[path]),c=>c.charCodeAt(0));
      urls[path]=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
    }
    return urls[path];
  }`;
const html=read('index.html')
  .replace('href="assets/token5.webp"','href="'+data('assets/token5.webp')+'"')
  .replace(/<link rel="stylesheet" href="style\.css[^"]*">/,()=>'<style>'+css+'</style>')
  .replace('</head>',()=> '<!-- '+read('assets/ui/OFL.txt')+' -->\n</head>')
  .replace(/<script src="([\w.]+)(?:\?v=[\d.]+)?"><\/script>/g,(_,f)=>{
    const js=read(f).replace('const file=path=>path;',()=>resolver);
    return '<script>'+js+'</script>';
  });
fs.writeFileSync(path.join(__dirname,'mad-roots.html'),html);
