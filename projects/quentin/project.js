const L=require('./lib.js');
const bits=[];
const B=(t,scn,plane,who,o={})=>bits.push([t,scn,plane,who,o]);
const N=(t,ins,o={})=>bits.push([t,'cafe','w','',{...o,ins}]);
for(const ch of ['./ch1.js','./ch2.js','./ch3.js','./ch4.js'])require(ch)(B,null,N);
bits.sort((a,b)=>a[0]-b[0]);
module.exports={title:'quentin',fps:30,voice:'voice.mp3',words:L.words,
 cta:{name:'WHAT IFS',at:[130,-18]},
 music:[[71,98,'tense'],[400,470,'tense'],[669,800,'tense'],[839,900,'sad'],[948,999,'romantic']],
 shots:L.build(bits)};
