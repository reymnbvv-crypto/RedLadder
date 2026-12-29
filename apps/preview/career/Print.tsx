import {memo} from 'react'

// 依景深疊印的縣城街景。每一層只用同一組油墨色，留白透出紙色。
function colonnade(n:number){
  return Array.from({length:n},(_,i)=><rect key={i} x={i*37} width="11" height="158" fill="#f1d59f"/>)
}
function windows(n:number){
  return Array.from({length:n},(_,i)=><use key={i} href="#st-window" x={i*33}/>)
}
function grove(x:number,y:number,heights:number[]){
  return heights.map((h,i)=><use key={i} href="#st-grove" transform={`translate(${x+i*34},${y}) scale(${h})`}/>)
}
function wheels(x:number,y:number){
  return <g transform={`translate(${x},${y})`}>
    <circle r="28" strokeWidth="4"/>
    <circle r="2" strokeWidth="3"/>
    {Array.from({length:10},(_,i)=><path key={i} strokeWidth=".65" transform={`rotate(${i*18})`} d="M-27 0H27"/>)}
  </g>
}
export const Print=memo(function Print(){
  return <svg className="st-print" viewBox="0 0 1120 840" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="st-sky" x1="0" y1="0" x2=".2" y2="1">
        <stop stopColor="#f7ecd2"/><stop offset=".48" stopColor="#f5e4bd"/><stop offset="1" stopColor="#ebc288"/>
      </linearGradient>
      <linearGradient id="st-sun" x2="0" y2="1">
        <stop stopColor="#d9502e"/><stop offset=".68" stopColor="#e2723e"/><stop offset="1" stopColor="#eeaa63"/>
      </linearGradient>
      <linearGradient id="st-ground" x1=".4" y1="0" x2=".5" y2="1">
        <stop stopColor="#f9eabc"/><stop offset="1" stopColor="#da9e63"/>
      </linearGradient>
      <mask id="st-disc"><rect width="1120" height="840" fill="white"/><path d="M240 280l198 10-274-4m77-73 169 5-208-2m120 103 248 1v11z" fill="black"/></mask>
      <g id="st-grove">
        <path fill="#254f42" d="M-5 0l2-53-34-15 5-11-11-8 7-5-7-18 11-6-4-10 11-12-2-5 11-4 4-16 10 6 6-12 7 9-3 5 13-1 1 12 9 4-5 8 14 16-6 3 9 11-6 6 1 24-7 1-4 9-24 9L6 0Z"/>
        <path fill="#41614a" d="M-10-59l-25-11 5-9-11-8 7-7-6-13 12-7-4-9 13-12-2-6 12-6-1-10 12 8-10 19 5 12-5 24 7 30Z"/>
        <path fill="#c59651" d="M-10-56l6-28-13-24 13 17 2-49 2 41 17-25-16 35 4 30-7-21-2 29Z"/>
      </g>
      <g id="st-window">
        {[0,43,86,129].map(y=><g key={y} transform={`translate(0 ${y})`}>
          <path fill="#f6d695" d="M-2-2h25v34H-2Z"/>
          <path fill="#2a4f4d" d="M-1-2h23v32H-1Z"/>
          <path fill="#799083" d="M4 5h16v23H4Z"/>
          <path stroke="#f6d695" strokeWidth="1.4" d="M11-1v30M1 8h20"/>
          <path fill="#7f4630" d="M-3 31h28v3H-3Z"/>
        </g>)}
      </g>
      <g id="st-pole">
        <path fill="#3a5547" d="M-6 0l3-337h6L7 0Zm-30-309h72v6h-72Zm7 21h61v5h-61Z"/>
        <path d="M-29-304v-13m17 13v-13m24 13v-13m17 13v-13m-7 29v-9m-42 9v-9" stroke="#3a5547" strokeWidth="5"/>
        <path d="M-29-304L0-282l29-22" fill="none" stroke="#3a5547" strokeWidth="2"/>
      </g>
      <g id="st-bike" strokeLinecap="round" fill="none" stroke="currentColor">
        {wheels(0,0)}{wheels(78,0)}
        <path d="M0 0l18-41h42L33 1ZM18-45l16 47m44-2L56-52l6-7h10M6-47h21M-21-32H19M-13-32L-3-4" strokeWidth="4"/>
        <path d="M49-28q25-19 51 3M22-22q-22-25-47 3" strokeWidth="3"/>
        <path d="M40 11L26-8m7 9v31m-4-18 13-1m-14 5-4 11" strokeWidth="3"/>
      </g>
      <g id="st-cyclist" fill="currentColor">
        <use href="#st-bike"/>
        <path d="M16-85q-6-14 7-17 18 1 12 17l-6 6 22 20 16 3-3 5-19-2-17-13-4 16L37-42l-3 42h15v4H25l-3-36L6-42 8-71l11-11Z"/>
      </g>
      <g id="st-birds" fill="#385349">
        <path d="M0 0q12-5 21 4 9-11 23-11-15 3-23 17Q12 1 0 0m68-19q10-3 16 2 10-6 15-5-9 4-15 10-5-4-16-7m38 62q10-3 19 1 9-8 17-6-9 2-16 11-8-5-20-6Z"/>
      </g>
    </defs>
    <path fill="url(#st-sky)" d="M0 0h1120v840H0Z"/>
    <circle cx="441" cy="273" r="150" fill="url(#st-sun)" mask="url(#st-disc)"/>
    <path fill="#fff0cb" d="M-20 223q34-11 100-10 31-34 89-21 18-22 66-12 20 7 38 28 76-8 87 3l99 10-260 5Zm0 73 263-8 80 5 106 7-424 12Zm520-95 110-10q44-23 94-15 22-33 85-32 69 1 93 34 90-4 124 12l-390 12Z"/>
    <path fill="#d5cc9e" d="M0 355l69-16 20 8 43-12 22 5 29-7 38 8 48-11 62 17 38 3 24 10 29-7 42-20 16-5 37-24 17 6 29-8 11-14 42-25 13 2 13-9 47-1 18-10 66 34 16-9 62 3 57 21 77-9 50 21 85-8v295H0Z"/>
    <path fill="#acc0a7" d="M0 376l87-12 27 9 67-12 69 21 70 6 46 11 86-39 24-5 39-23 38-8 44-31 30-12 24-4 52-34 21 2 45-12 32 18 33 4 16 11 103-24 109 53 58-25v322H0Z"/>
    <path fill="#779988" d="M0 452l64-16 91 11 46-14 22 12 72-7 62-23 28 5 76-20 49-22 30 3 30-10 14-9 50-12 75-45 33-6 32-20 29 7 31-10 48 7 22 13 64-45 23-7 99-57 50 2v438H0Z"/>
    <use href="#st-birds" x="193" y="153" transform="rotate(-13 193 153)"/>
    <use href="#st-birds" transform="translate(432 113) scale(.55)"/>
    <path fill="#648376" d="M84 449h90v-34h4v34h40v-27h42v13h38v-7h42v14h31v-32h36v-9h8v-33h5v37h27v40h60v-24h41v149H84Z"/>
    <path fill="#e5ce98" d="M54 573v-97h209v-14h87v44h35v-37h174v109Z"/>
    <path fill="#3d6254" d="M56 466h152l-11 21H75Zm225-24h81l12 21H268Z"/>
    <path fill="#50735b" d="M344 533h6v37h-6Zm15 4h6v33h-6Zm-16-60h6v22h-6Zm-23 0h6v22h-6Zm-23 0h6v22h-6Z"/>
    <g opacity=".94">{grove(100,565,[.81,.62,.74,.56,.9,.73,.55,.45,.7,.51,.63,.8,.77,.81,.77,.8,.72,.72,.99])}</g>
    <path fill="url(#st-ground)" d="M0 556l1120-18v324H0Z"/>
    <path fill="#e3bf81" d="M310 560l283 11-90 9 384 18 101-26-178-30Z"/>
    <g transform="translate(415 339) skewY(-3)">
      <path fill="#e1aa75" d="M0 0h513v212H0Z"/>
      <path fill="#79442e" d="M0 0h513v18H0zM0 201h513v11H0z"/>
      <path fill="#fff0bd" d="M-10-4h533v8H-10Zm10 20h519v4H0Zm0 171h519v5H0Z"/>
      <g transform="translate(14 28)">{windows(15)}</g>
      <path fill="#477168" d="M0 211v-211l-37 14v186Z"/>
      {[0,1,2,3].map(i=><path key={i} transform={`translate(0 ${i*43})`} d="M-31 40l25-15v31l-25 8Z" fill="#2b4c44"/>)}
      <path d="M-36 4L-7-4v11l-34 8Z" fill="#b79061"/>
      <path d="M107-25H402V215H107Z" fill="#875439"/>
      <path d="M122-9H386V215H122Z" fill="#2d5151"/>
      <g transform="translate(143 20)">{windows(7)}</g>
      <path d="M122 179h265v39H122Z" fill="#203e3b"/>
      <path d="M207 218V174h91v44" fill="#cd945c"/><path d="M214 218v-37h36v37m5 0v-37h36v37Z" fill="#476665"/>
      <g transform="translate(118 15) scale(1 1.07)">{colonnade(8)}</g>
      <path d="M97-50h314v44H97Z" fill="#d6a069"/>
      <path d="M100-37h304V-8H100Z" fill="#f2d194"/>
      <path d="M97-8h314v20H97Z" fill="#bc5c37"/>
      <path d="M95 4h319v9H95Z" fill="#ffe7aa"/>
      <path d="M91-50h325v9H91Z" fill="#9d4129"/>
      <path d="M86-56h334v8H86Z" fill="#f7deb2"/>
      <path d="M81-59h344v4H81Z" fill="#b55735"/>
      <path d="M198-37h110v28H198Z" fill="#ad4532"/>
      <path d="M253-34l3 8h9l-7 5 3 9-8-6-7 6 2-9-7-5h9Z" fill="#efcb83"/>
      <path d="M253-59v-118" stroke="#916443" strokeWidth="3"/>
      <path d="M255-178q21-18 56-8t61 0l-8 24 8 26q-23 10-60 0t-57 10Z" fill="#b52e1a"/>
      <path d="M255-178q21-18 56-8t61 0l-44 10-39-3-34 25Z" fill="#d74822"/>
      <path d="M117 205h270v11H117Zm-8 15h288v9H109Zm-9 12h308v8H100Z" fill="#ffffd2"/>
      <path d="M108 215h290v6H108Zm-9 12h313v6H99Zm-7 12h326v6H92Z" fill="#706d4a"/>
      <path d="M121 214V14m37 200V14m185 200V14m37 200V14" stroke="#f0cb84" strokeWidth="12"/>
    </g>
    <g>{grove(370,573,[.96,.7,1.2,.94,.92])}{grove(811,585,[1.01,1.18,.99,1.3,1.62,1.4,1.5,1.55,1.35,1.43])}</g>
    <path fill="#f1daa7" d="M346 560l188 4v21l-185-13Zm442-10 332-48v99l-332-19Z"/>
    <path d="M334 555l206 7v5l-206-6Zm452-9 334-50v15l-334 42Z" fill="#8e4d36"/>
    {[0,1].map(i=><g key={i} transform={i?'translate(783 471) scale(1.13)':'translate(513 488)'}>
      <path d="M0 14h40v91H0Z" fill="#d39156"/><path d="M20 14h20v91H20Z" fill="#8b5334"/>
      <path d="M-3 10h46v9H-3Zm-1 79h48v16H-4Z" fill="#7b4934"/>
      <path d="M-2 8h44v6H-2Z" fill="#ffe5a3"/>
      <circle cx="20" cy="0" r="11" fill="#f5e9c6"/>
    </g>)}
    <path fill="#6e875f" d="M478 583L54 660l333-94 164 24Zm313 4 329 21v56l-102-29 45 39-102-37 36 32-63-36-22-22 9 29Z"/>
    <path d="M526 587L78 784l100-91Zm260 2 200 97-132-51 126 75-89-28Z" fill="#f2d594"/>
    <path d="M1120 659L805 599l315 94Zm0 46L837 630l283 115Zm-497-66 96-8 163 14-202-9ZM276 696l81 3-237 18z" fill="#5d7656"/>
    <g fill="none" stroke="#395646">
      <path d="M100 475Q323 475 416 363Q707 392 982 171L1140 75M102 478Q288 502 392 372Q609 442 921 174L1140 50M48 481Q292 540 417 386Q705 456 985 199L1140 138" strokeWidth="2"/>
      <path d="M0 406Q303 525 402 364Q734 379 953 162L1140 30"/>
    </g>
    <use href="#st-pole" transform="translate(403 587) scale(.72)"/>
    <use href="#st-pole" transform="translate(950 641) scale(1.49)"/>
    <path d="M1096 39Q949 188 885 108L871 78l-44 4-65-26-20-39 30-27h368v314l-30-88-89 151-20-12 71-180Z" fill="#224f42"/>
    <path d="M1120 0H748l53 35 37 2 15 23 41 2 24 41 49 11 23 26 22-10 19 54 64 28 25-26Z" fill="#183f39"/>
    <path d="M674 0l53 9-13 19 35-1 27 28 27-8 15 29 27-1 26 42 39-5-15-17-12-43-62-23-18 9-9-38Z" fill="#54704a"/>
    <path d="M1120 28l-54 23-33 41-37-11-13 24-34-5 11 24-21 12 22 18 53 6 14 19 41 21 53-16Z" fill="#324f40"/>
    <g color="#30504a">
      <use href="#st-cyclist" transform="translate(702 601) scale(.42)"/>
      <use href="#st-cyclist" transform="translate(890 636) scale(-.53 .53)"/>
      <use href="#st-cyclist" transform="translate(323 615) scale(.52)"/>
    </g>
    <path d="M808 653l312 66v121H651l114-22-83-5 164-32-194-18 335-8-111-54 152 21Z" fill="#587557"/>
    <path d="M969 650l151 23v167H766l107-18-65-16 216-18-105-31 72-13-79-58 100 29Z" fill="#284d40"/>
    <use color="#23433a" href="#st-bike" transform="translate(1034 690) scale(-1.52 1.52) skewY(-5)"/>
    <path d="M443 750l58 1 112-30 82-2 95 19-192-3 44 29-64-8 142 84H508Z" fill="#a78152"/>
    <path d="M423 810l45-24 48 2 109-33 138-6-116 18-81 26 40 16 160-4-82 16 74 19H396Z" fill="#52664d"/>
    <g transform="translate(475 453)">
      <path d="M-44 120l-16-35 15-35L-9 41 8 36 44 51l12 29-18 77m-12-99-48-15 3 12Z" fill="#fae0ac"/>
      <path d="M-17 12h35l-1 26 11 9-34 19-12-14Z" fill="#b67948"/>
      <path d="M-20 6q3-24 28-19 17 4 13 31l-8 14-23 1-10-11Z" fill="#193938"/>
      <path d="M-16 0q15-12 30-4l3 3Q1-5-15 6Z" fill="#536049"/>
      <path d="M-8 53L-35 57Q-57 60-54 103l-12 77 16 8 16-78 56 26 21 36 14-2-2-64 1-36q-1-19-24-20L18 38l-7 12-20 6Z" fill="#d6a263"/>
      <path d="M41 98l15-27q9 11 7 47l5 71-16 3-9-57Z" fill="#354e40"/>
      <path d="M-11 50L-42 58Q-70 58-76 166l-7 36 19 6 20-92-12 95h84l10-87 10 65 16 4-14-87 4-45-39-15Z" fill="#36584d"/>
      <path d="M-13 38l25 4 2 7-26 3-12 8-4-13Z" fill="#496c57"/>
      <path d="M-74 180l14-78 10-25 3 36-11 45-2-29-12 61m28-50 27 31-29-18 46 20 26-38 9 64-84 16Z" fill="#213e3a"/>
      <path d="M-67 208l-6-1 13-96 17-47 13-6-10 6-10 28-12 73ZM14 63L-14 126l4-5 21-64 10-4-6-5-6 3-6 11Z" fill="#d6b574"/>
      <path d="M-81 203l6 19 9 2 6-11-2-8Zm133-12 1 13 10 5 4-8v-9Z" fill="#bc7549"/>
      <path d="M-46 204l1 59-17 86 23 1 42-124 5 86 14 23h24l-7-29-3-98Z" fill="#162f30"/>
      <path d="M-50 217l13 16 26-7-23 10-13 72 15-40-16 64-12 13Zm78-7-4 21 17 82-5-68Z" fill="#486054"/>
      <path d="M-62 341l24 2-3 16-25 6-4-5Zm85-17 21 3 19 9-1 7-38-3-5-5Z" fill="#0f2c2b"/>
      <path d="M44 217l-2-11 30-1 3 11" fill="none" stroke="#5c3623" strokeWidth="5"/>
      <path d="M17 217l87-7 7 60-86 10Z" fill="#844329"/>
      <path d="M17 217l87-7 3 22-87 9Z" fill="#ae6134"/>
      <path d="M29 239l72-8-16 18-32 4Z" fill="#4e3122"/>
      <path d="M18 217l8 64 85-9-3-9-72 9-7-55Z" fill="#422f25"/>
      <path d="M57 240h13v8H57Z" fill="#e8b768"/>
    </g>
  </svg>
})
