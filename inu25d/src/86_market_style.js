// Shared by the fitting room and the shop shelves. Keep the pause bag separate.
window.G.marketStyle=`
.cham-shop.cham-market{background:radial-gradient(ellipse at top,#62516ac7,#24213ded);color:#493547}
.cham-market .cham-card{background:#fffaf2;border:2px solid #fff2cf;box-shadow:0 0 0 3px #b46c74,0 18px 65px #28163170;border-radius:21px}
.cham-market .cham-card header{background:linear-gradient(165deg,#fff7e7,#ffe5e8);border-top:7px solid transparent;border-image:repeating-linear-gradient(90deg,#b74c65 0 22px,#ffe9c8 22px 44px) 7}
.cham-market .cham-kicker{color:#895958;letter-spacing:.1em}
.cham-market .cham-card h2{font-family:serif;font-weight:900;color:#743148;letter-spacing:.04em}
.cham-market .cham-card .cham-tabs{padding:4px;background:#f4d6cf;border-radius:15px;gap:3px}
.cham-market .cham-tabs button{background:transparent;border-color:transparent;color:#72384a;min-height:40px;font-weight:700}
.cham-market .cham-tabs button[aria-pressed=true]{background:#863951;color:white;box-shadow:0 2px 4px #57213744}
.cham-market .cham-card .cham-count{background:#fffbf2;color:#644847;border-bottom:1px solid #ecd7bf;font-weight:600}
.cham-market .cham-list{background:radial-gradient(#edddc9 1px,transparent 1px) 0 0/14px 14px,#fbefdc;scroll-padding-block:14px}
.cham-market .cham-list .cham-item{background:#fffefb;border:1px solid #e2c9b4;box-shadow:0 3px 0 #e9cfb4;border-radius:17px;display:flex;flex-direction:column;gap:7px;padding:12px}
.cham-market .cham-item .cham-display{background:radial-gradient(ellipse at 50% 75%,#fffce7,#ffe5c2);border:none;border-radius:12px;box-shadow:inset 0 -5px #d49965;margin:0}
.cham-market .cham-display small{bottom:auto;top:5px;left:5px;background:#865036;color:white;padding:2px 7px;border-radius:12px;font-size:11px}
.cham-market .cham-list .is-worn{border-color:#348971;background:#f5fffa}
.cham-market .is-worn .cham-display{background:linear-gradient(#d9f2ec,#fff9d4)}
.cham-market .is-worn .cham-display small{background:#26725d}
.cham-market .cham-item .cham-price{color:#865219;background:#fff3cf;padding:3px 7px;border-radius:9px;font-size:13px}
.cham-market .cham-item h3{font-size:16px;margin:0;color:#56364a}
.cham-market .cham-item p{font-size:13px;margin:0;color:#624d57;line-height:1.55}
.cham-market .cham-item .forge-rank{grid-column:1/-1;text-align:center;font-variant-numeric:tabular-nums}
.cham-handling,.cham-handling+small{grid-column:1/-1}
.cham-handling{display:grid;grid-template-columns:1.35fr 1fr 1fr;gap:4px;margin:6px 0 2px;color:#694258;font-size:12px;text-align:center}
.cham-handling span{background:#fff0df;border-radius:8px;padding:4px 0}
.cham-handling b{display:block;color:#452c43;font-size:16px;font-variant-numeric:tabular-nums}
.cham-handling+small{display:block;text-align:right;color:#755764;font-size:11px}
.cham-market .cham-item .cham-trait{font-size:14px;font-weight:bold;color:#256152;background:#e9f6ed;padding:6px 9px;border-radius:8px}
.cham-market .cham-list .cham-item button:not(:disabled),.cham-market .cham-card .cham-finish{background:#913b54;color:white;border-color:#803248;border-radius:12px}
.cham-market .cham-item[data-weapon-id] button{margin-top:auto}
.cham-market .cham-card footer{background:#ffefe7;border-top:1px solid #eccfc0}
.cham-market .cham-message{color:#774254}
@media(max-width:540px){.cham-market .cham-card .cham-list:not(.cham-dressing){grid-template-columns:1fr;gap:10px;padding:10px}
.cham-market .cham-list .cham-item[data-weapon-id]{display:grid;grid-template-columns:28% 1fr;align-items:center;gap:6px 10px}
.cham-market .cham-item[data-weapon-id] .cham-display{grid-row:1/4;min-height:105px}
.cham-market .cham-item[data-weapon-id] .cham-display svg{max-width:95%;margin-top:12px}
.cham-market .cham-item[data-weapon-id] .cham-moves,.cham-market .cham-item[data-weapon-id] button{grid-column:1/-1}
.cham-market .cham-card .cham-tabs{padding:2px}
.cham-market .cham-card .cham-wallet:before{content:""}
.cham-market .cham-card header{padding:7px 10px}
.cham-market .cham-card .cham-item-top{flex-wrap:wrap}}
@media(max-height:450px){.cham-market .cham-card header{border:0;padding:4px 10px}.cham-market .cham-card .cham-tabs{padding:0}.cham-market .cham-tabs button{min-height:30px;padding:2px}.cham-market .cham-card .cham-count{padding-block:2px}}

.cham-shop.cham-market{background:#0c1219e8;color:#38251d}
.cham-market .cham-card{border:1px solid #e2b363;box-shadow:0 0 0 3px #392818,0 10px 50px #0009;background:#191e26;border-radius:15px}
.cham-market .cham-card header{position:relative;background:#182028;color:#ffedc3;border:0;padding:0 10px 7px}
.cham-market header:before{content:'';display:block;margin:0 -10px 6px;height:clamp(86px,13vh,145px);background:linear-gradient(90deg,#150d0bf2,transparent 68%),url('@@STORY_ASSET:cham-atelier.webp@@') 66% 48%/cover;border-bottom:2px solid #ca9957}
.cham-market header .cham-cat{position:absolute;top:0;right:5%;width:30%;height:clamp(80px,12vh,140px);background:none;border:0;box-shadow:none}
.cham-market header .cham-cat svg{display:none}
.cham-market .cham-card header h2,.cham-market header .cham-kicker{display:block;position:absolute;left:15px;top:14px;margin:0;color:#ffe2a5;text-shadow:0 1px 4px #100703;pointer-events:none}
.cham-market .cham-card header h2{top:36px;color:#fff4d1;font-size:clamp(17px,4.6vw,26px);letter-spacing:0}
.cham-market .cham-card .cham-tabs{background:#10161c;border:1px solid #806344;border-radius:9px}
.cham-market .cham-tabs button{color:#f6dfb3;font-size:14px;border-radius:7px}
.cham-market .cham-tabs button[aria-pressed=true]{background:linear-gradient(#ffdf91,#dfaa52);color:#37210a;box-shadow:0 0 12px #ffc56135}
.cham-market .cham-toolbar label{color:#f7e2c2}
.cham-market .cham-toolbar select{background:#28343d;color:#fff5de;border:1px solid #867350;border-radius:7px}
.cham-market .cham-toolbar .cham-wallet{color:#ffdc80;background:#302517;border:1px solid #cfa15c}
.cham-market .cham-card .cham-count{background:#27353c;color:#f3e6ca;border-color:#a48150}
.cham-market .cham-list{background:linear-gradient(110deg,#3c2a22,#171a23);gap:12px}
.cham-market .cham-list .cham-item{border-radius:11px;background:linear-gradient(115deg,#fffbef,#f4e6c9);border:1px solid #deb878;box-shadow:inset 0 0 0 3px #fff9e277,0 3px 5px #10090066}
.cham-market .cham-list .cham-item.is-worn{background:#e6f4ec;border-color:#7de6c9}
.cham-market .cham-list .cham-item .cham-display{background:radial-gradient(ellipse,#71828a,#233342 78%);box-shadow:inset 0 0 0 2px #c89a55}
.cham-market .cham-display small:empty{display:none}
.cham-market .cham-item .cham-price{color:#633506;background:#ffe4a8}
.cham-market .cham-item h3{color:#382316;font-size:17px}
.cham-market .cham-item .cham-trait{color:#1e574b;background:none;padding:0}
.cham-market .cham-handling{grid-template-columns:1.24fr 1fr 1fr;margin:1px 0;gap:1px;border-radius:7px;overflow:hidden;background:#d8c5a6}
.cham-market .cham-handling span{border-radius:0;background:#fffaf0;color:#725534}
.cham-market .cham-handling b{color:#273b42}
.cham-market .cham-item details{grid-column:1/-1;font-size:14px;color:#5e4227}
.cham-market summary{cursor:pointer;padding:7px 3px;font-weight:700}
.cham-market .cham-card footer{background:#17242b;border-color:#b8915a}
.cham-market .cham-card footer .cham-message{color:#ffedcc}
.cham-market .cham-list .cham-item button:not(:disabled),.cham-market .cham-card .cham-finish{background:linear-gradient(#237168,#124740);color:white;border:1px solid #c6a76b}
.cham-market .cham-card footer button:not(.cham-finish){background:#303b45;color:#ffe9c1;border-color:#b8915a}
.cham-market .cham-list>p{color:#fff1c8}
@media(max-height:590px){.cham-market header:before,.cham-market header .cham-cat,.cham-market .cham-card header h2,.cham-market header .cham-kicker{display:none}.cham-market .cham-card header{padding-top:4px}}
`;
