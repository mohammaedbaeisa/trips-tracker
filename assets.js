const ASSET_FILES={logo:'logo.png',patw:'pat_w.png',patg:'pat_g.png'};
for(const i of document.querySelectorAll('img[data-asset]')){i.addEventListener('error',()=>{i.hidden=true});i.src=ASSET_FILES[i.dataset.asset]}
{const l=document.createElement('link');l.rel='icon';l.href='logo.png';document.head.appendChild(l)}
{const s=document.createElement('script');s.src='report.js';document.body.appendChild(s)}
