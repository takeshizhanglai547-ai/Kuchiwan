// Hand-drawn shop miniatures. Palette and silhouette match the outfit on the rig.
(function(){'use strict';const G=window.G;
const cream='#fff1cc',gold='#ffd365',ink='#533a48';
function path(d,fill='none',extra=''){return '<path d="'+d+'" fill="'+fill+'" '+extra+'/>';}
function dot(x,y,r,fill,stroke=true){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"'+(stroke?'':' stroke="none"')+'/>';}
function mirror(half){return half+'<g transform="translate(120) scale(-1 1)">'+half+'</g>';}
function insignia(row,x,y,scale=1){
 const shape={
  sprout:path('M0 8Q-17 9-14-6Q-4-7 0 1Q1-9 13-10Q17 6 0 8','#a3dc6c')+path('M-6 0L0 7L7-3'),
  sakura:path('M0-9C6-16 11-9 8-5C17-6 16 6 8 5C11 13 2 15 0 10C-5 16-13 10-8 4C-16 5-16-6-8-5C-10-11-4-14 0-9Z','#fff3ed')+dot(0,0,3.7,gold),
  moon:path('M3-13A13 13 0 1 0 13 4Q-6 9 3-13Z',gold)+path('M9-13L11-9L15-7L11-6L9-2L7-6L3-7L7-9Z',cream),
  sun:path('M0-15L4-9L11-11L10-4L15 0L10 5L11 11L4 10L0 15L-4 10L-11 11L-10 4L-15 0L-10-4L-11-11L-4-9Z',gold)+dot(0,0,7,'#ff8952')
 };
 return '<g transform="translate('+x+' '+y+') scale('+scale+')" stroke-width="2">'+(shape[row.series]||path('M0-13L10 0L0 13L-10 0Z',row.trim)+dot(0,0,5,row.color))+'</g>';
}
function head(row){
 const c=row.color,t=row.trim;
 if(row.series==='sprout')return path('M75 57Q68 20 100 9Q109 35 87 43L95 29L82 36L80 56',cream)+path('M81 49Q85 29 99 14')+
  path('M26 61Q23 20 57 24Q83 23 90 64Z',c)+path('M27 55Q60 44 88 55L89 65H26Z',t)+
  path('M13 64Q58 49 107 65Q103 81 59 78Q20 77 13 64Z',c)+insignia(row,71,53,.82);
 if(row.series==='sakura')return mirror(path('M32 40L13 75L43 80L54 50Z',t)+path('M28 49L19 62L43 69L48 51Z',c))+
  path('M26 56C27 13 93 13 94 56Q60 64 26 56Z',c)+path('M31 54Q60 42 89 54L95 63Q60 57 25 64Z',t)+
  mirror(path('M57 45Q26 38 20 11Q46 31 62 30L60 44Z',gold))+insignia(row,60,40,1.1);
 if(row.series==='moon')return path('M28 59Q28 17 60 17Q91 17 92 57L82 78L60 86L37 78Z',c)+
  mirror(path('M30 60Q12 47 10 28Q17 34 31 38L42 61Z',t)+path('M37 61L41 74L45 58Z',cream))+
  path('M28 48L60 56L92 48L91 61L60 71L29 61Z',t)+path('M60 56V71')+insignia(row,60,34);
 return path('M26 72L17 27L42 45L60 14L78 45L103 27L94 72Z',t)+
  path('M33 64L28 45L46 56L60 32L74 56L92 45L88 64Z',c)+path('M25 67Q60 58 95 67L93 77Q60 83 27 77Z',gold)+
  dot(60,14,5,cream)+mirror(dot(17,27,5,cream)+dot(37,70,3,c))+insignia(row,60,61,.95);
}
function chest(row){
 const c=row.color,t=row.trim,s=row.series;
 const base=path('M42 17L21 26L30 52L33 77Q60 89 87 77L90 52L99 26L78 17Q60 42 42 17Z',s==='sprout'?t:c);
 if(s==='sprout')return base+mirror(path('M42 17L35 20L23 26L16 46L36 53L43 35Z',c)+path('M39 27L56 68L62 59L43 22Z',cream))+
  path('M32 64L88 64V75H32Z',c)+insignia(row,60,52,.88);
 if(s==='sakura')return base+mirror(path('M37 19L19 24L12 54L36 57L42 24Z',t)+path('M19 32L39 35L37 47L16 44Z',c)+path('M42 23L46 26V70H42Z',t))+
  path('M35 62H85V73H35Z',t)+path('M43 45H77M43 53H77')+insignia(row,60,51,1.05);
 if(s==='moon')return base+mirror(path('M42 20Q20 14 12 41L34 53L45 32Z',t)+path('M33 44L60 59V85L36 76Z',t))+
  path('M40 28L60 42L80 28')+insignia(row,60,54);
 return base+mirror(path('M45 18Q21 8 9 38L29 51L47 36Z',t)+path('M37 47L60 66V80L36 66Z',t)+dot(25,32,4,c))+
  path('M45 20L60 32L75 20L68 38H52Z',cream)+insignia(row,60,50);
}
function legs(row){
 const c=row.color,t=row.trim,s=row.series;
 const boots=mirror(path('M25 27L56 32L53 78Q13 89 12 74Q12 64 24 63Z',s==='sprout'?t:c)+
  path('M17 70Q25 74 53 67V78Q14 89 12 75Q11 68 17 70Z',t)+
  (s==='sun'||s==='moon'?path('M21 43L40 32L56 47L41 66L26 57Z',t)+dot(40,49,4,c):path('M26 50L52 51M25 58L52 59')));
 return boots+(s==='sakura'?path('M34 17L85 17L102 62L63 66L60 41L55 66L18 62Z',t)+mirror(path('M43 21L33 61L43 64L51 23Z',c)):
   mirror(path('M22 24L58 27L56 43L21 40Z',c)))+
  path('M27 15Q60 9 93 15L91 28Q60 34 29 28Z',t)+insignia(row,60,23,.77);
}
function cape(row){
 const c=row.color,t=row.trim,s=row.series;
 const hem=s==='sakura'?'L89 70L76 80L60 70L45 82L32 72L16 77':s==='moon'?'Q83 64 60 87Q36 64 16 77':'Q57 95 16 77';
 return path('M38 18Q60 29 82 18Q83 50 104 77'+hem+'Q37 47 38 18Z',c)+
  mirror(path('M38 20Q35 42 17 76L28 79Q46 47 44 26Z',t)+path('M48 45L40 67','none','opacity=".45"'))+
  path('M35 23Q27 7 48 14Q60 23 72 14Q93 7 85 23L60 37Z',s==='sun'?cream:t)+
  (s==='moon'?mirror(path('M33 46L36 51L41 54L36 57L33 62L30 57L25 54L30 51Z',gold)):'')+
  insignia(row,60,30,.88);
}
function suit(row){
 const c=row.color,t=row.trim,s=row.series;
 const ears={
  panda:dot(38,23,12,t)+dot(38,23,6,'#edaeb3',false),
  dragon:path('M30 36L19 9L46 24Z',t),
  prison:path('M32 27L36 10H61V26Z',c)+path('M34 18H61V23H33Z',t),
  penguin:path('M43 29L60 23V36Z',t),
  rabbit:path('M39 34C12 4 42-9 48 30Z',c)+path('M40 25Q31 6 42 15',t),
  bear:dot(38,23,11,c)+dot(38,23,5,t,false),
  frog:dot(42,22,12,c)+dot(42,21,6,cream,false)+dot(42,21,3,ink,false),
  fox:path('M31 37L28 8L54 25Z',c)+path('M34 28L33 17L46 25Z',t)
 };
 return mirror(ears[s]+path('M37 60Q21 74 39 77L42 87Q57 93 60 82L60 58Z',c))+
  path('M41 59Q59 49 79 59L76 81Q60 89 44 81Z',c)+path('M48 63Q60 58 72 63L68 78Q60 82 52 78Z',t)+
  path('M60 20C16 17 14 67 60 66C106 67 104 17 60 20Z',c)+
  (s==='frog'?path('M53 26Q60 33 67 26'):mirror(dot(50,29,2,ink,false))+dot(60,31,3,ink,false))+
  path('M60 36C30 34 28 62 60 62C92 62 90 34 60 36Z','#ffedcd')+
  mirror(dot(50,47,2.8,ink,false)+dot(44,53,3.5,'#ffb1a8',false))+dot(60,50,2,ink,false)+path('M55 53Q60 58 65 53');
}
G.wardrobeArt=row=>'<svg viewBox="0 0 120 96" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><ellipse cx="60" cy="83" rx="40" ry="6" fill="#8f504b" opacity=".14"/><g stroke="'+ink+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">'+
 ({head,chest,legs,cape,costume:suit})[row.slot](row)+'</g></svg>';
})();
