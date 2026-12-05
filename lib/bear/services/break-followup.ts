// Recharge, after "Sounds good": one short question that makes the break easier to actually take, and teaches Bear what
// recharges her. It's one tap (a few options, or "Skip"), asked once per topic, and the answer is turned straight into help:
// a link to comedy podcasts, a park nearby, a hello to the friend she named. Next time Bear already knows, so it goes straight
// to the help and words the idea her way ("Put on a comedy podcast and get comfy"). Shared by the screen and the server.
export interface FollowOption{id:string;label:string}
export interface FollowUp{topic:string;question:string;options:FollowOption[];
 // A name or a few words of her own (who lifts her up, a trip she loved). Her people's names are offered as options.
 free?:{placeholder:string}|null;people?:boolean}
export interface Help{line:string;link:{label:string;url:string}|null}
export interface Answer{choice:string;label:string;at:string}

const q=(topic:string,question:string,options:[string,string][],extra:Partial<FollowUp>={}):FollowUp=>({topic,question,options:options.map(([id,label])=>({id,label})),...extra});
export const FOLLOW_UPS:Record<string,FollowUp>={
 podcast:q('podcast','What kind of podcasts do you like?',[['comedy','Comedy'],['crime','True crime'],['stories','Stories & interviews'],['ideas','News & big ideas'],['calm','Calm & mindful']]),
 music:q('music','What sort of music lifts you?',[['upbeat','Upbeat & happy'],['chill','Calm & chilled'],['throwback','Songs from when I was younger'],['singalong','Big singalongs'],['classical','Classical']]),
 watch:q('watch','What do you feel like watching?',[['comedy','A comedy'],['cosy','Something cosy'],['reality','Reality TV'],['nature','Nature or travel'],['rewatch','An old favourite']]),
 read:q('read','What do you like reading?',[['novels','Novels'],['crime','Crime & thrillers'],['true','True stories'],['light','Something light'],['mags','Magazines']]),
 learn:q('learn','What are you curious about lately?',[['history','History'],['science','Science & nature'],['places','Places & travel'],['people','People & their stories'],['food','Food']]),
 walk:q('walk','Where do you like to walk?',[['block','Around the block'],['park','A park'],['water','By the water'],['new','Somewhere new']]),
 people:q('people','Who always lifts you up?',[],{free:{placeholder:'Their name'},people:true}),
 create:q('create','What do you love making or doing?',[['draw','Drawing or colouring'],['garden','Gardening'],['bake','Baking'],['craft','Craft or sewing'],['play','Playing music'],['puzzle','Puzzles']]),
 sip:q('sip','What’s your favourite thing to sip?',[['tea','Tea'],['coffee','Coffee'],['choc','Hot chocolate'],['cold','Something cold']]),
 unwind:q('unwind','What helps you switch off?',[['quiet','Total quiet'],['music','Soft music'],['sounds','Rain or nature sounds'],['audio','An audiobook'],['warm','Something warm']]),
 trip:q('trip','Which trip do you love looking back on?',[],{free:{placeholder:'e.g. Bali, or Mum’s 60th'}}),
};
// Which question goes with which idea. Ideas not listed (fresh air, play with the kids, a chat with a neighbour) need none.
export const TOPIC_OF:Record<string,string>={'podcast':'podcast','one-song':'music','music-few':'music','episode':'watch','read-pages':'read','chapter':'read',
 'learn-curious':'learn','short-walk':'walk','long-walk':'walk','hello-friend':'people','call-someone':'people','doodle':'create','hobby':'create',
 'tea':'sip','cuppa-partner':'sip','rest-eyes':'unwind','sit-still':'unwind','bath':'unwind','trip-photos':'trip'};

const low=(s:string)=>s.charAt(0).toLowerCase()+s.slice(1);
const search=(base:string,term:string)=>`${base}${encodeURIComponent(term)}`;
const PODCASTS='https://podcasts.apple.com/au/search?term=',MUSIC='https://music.apple.com/au/search?term=',MAPS='https://maps.apple.com/?q=';
const POD_TERM:Record<string,string>={comedy:'comedy',crime:'true crime',stories:'interviews',ideas:'ideas',calm:'meditation'};
const MUSIC_TERM:Record<string,string>={upbeat:'feel good hits',chill:'chill',throwback:'throwback hits',singalong:'singalong',classical:'calm classical'};
const LEARN:Record<string,string>={history:'Portal:History',science:'Portal:Science',places:'Portal:Geography',people:'Portal:Biography',food:'Portal:Food'};

// What the answer turns into, for this idea: one line and (where it helps) one link. Never anything to buy or sign up for.
export function helpFor(ideaId:string,a:Answer):Help|null{
 const topic=TOPIC_OF[ideaId];if(!topic)return null;const L=low(a.label);
 switch(topic){
  case 'podcast':return {line:`Here are some ${L} podcasts to pick from. Find a comfy spot first.`,link:{label:'Find one in Podcasts',url:search(PODCASTS,POD_TERM[a.choice]||a.label)}};
  case 'music':return {line:ideaId==='one-song'?'Pick the one that makes you smile and play it start to finish.':'Put a few on and do nothing else for a bit.',link:{label:'Find some in Music',url:search(MUSIC,MUSIC_TERM[a.choice]||a.label)}};
  case 'watch':return {line:a.choice==='rewatch'?'An old favourite is perfect: nothing new to follow.':`Pick one ${({comedy:'comedy',cosy:'cosy',reality:'reality',nature:'nature or travel'} as Record<string,string>)[a.choice]||''} episode, just the one, and enjoy it.`.replace('one  episode','one episode'),link:null};
  case 'read':return {line:a.choice==='mags'?'Grab a magazine and flick through. No need to read every word.':`Grab your ${({novels:'book',crime:'thriller',true:'book',light:'easy read'} as Record<string,string>)[a.choice]||'book'} and a comfy seat.`,link:null};
  case 'learn':return {line:`Something on ${L} to wander through, just for interest.`,link:{label:'Have a look',url:`https://en.wikipedia.org/wiki/${LEARN[a.choice]||'Special:Random'}`}};
  case 'walk':return a.choice==='block'?{line:'Shoes on, out the door. Left or right, your call.',link:null}
   :{line:a.choice==='park'?'A park nearby, at your own pace.':a.choice==='water'?'Somewhere by the water, at your own pace.':'Somewhere you haven’t walked before.',link:{label:'Show me nearby',url:search(MAPS,a.choice==='park'?'park':a.choice==='water'?'beach':'walking track')}};
  case 'people':return ideaId==='hello-friend'?{line:`Send ${a.label} a quick hello. No plans to make.`,link:{label:'Open Messages',url:'sms:&body='+encodeURIComponent('Hi! Just thinking of you 😊')}}
   :{line:`Give ${a.label} a ring. No agenda, just a catch-up.`,link:null};
  case 'create':return {line:`Set out what you need for ${L.replace(/ or colouring$/,'')} so it’s ready to go.`,link:null};
  case 'sip':return {line:`Make your ${a.choice==='cold'?'drink':L} and sit down with it while it’s good.`,link:null};
  case 'unwind':return a.choice==='sounds'?{line:'Put some rain sounds on and close your eyes.',link:{label:'Find some in Music',url:search(MUSIC,'rain sounds')}}
   :a.choice==='music'?{line:'Some soft music, and nothing else for a bit.',link:{label:'Find some in Music',url:search(MUSIC,'calm piano')}}
   :a.choice==='audio'?{line:'Pop on your audiobook and let someone else do the talking.',link:null}
   :a.choice==='warm'?{line:'Get warm and cosy first: a blanket, a warm drink.',link:null}
   :{line:'Phone on Do Not Disturb, and let it be quiet for a bit.',link:null};
  case 'trip':return {line:`Open Photos and search “${a.label}”.`,link:{label:'Open Photos',url:'photos-redirect://'}};
 }
 return null;
}
// The idea in her words, once Bear knows what she likes.
export function personalLine(ideaId:string,a:Answer|undefined):string|null{
 if(!a)return null;const L=low(a.label);
 switch(TOPIC_OF[ideaId]){
  case 'podcast':return `Put on a ${L} podcast and get comfy.`;
  case 'music':return a.choice==='throwback'?'Something from when you were younger, just listening.':a.choice==='singalong'?'A big singalong, as loud as you like.':`Something ${L.replace(/ & /,' and ')}, just listening.`;
  case 'read':return a.choice==='mags'?'A magazine, a drink, and a comfy seat.':null;
  case 'walk':return a.choice==='block'?null:a.choice==='park'?'To a park nearby, at your own pace.':a.choice==='water'?'Somewhere by the water, at your own pace.':null;
  case 'people':return ideaId==='hello-friend'?`Maybe ${a.label}? Just because, with no plans to make.`:`Maybe ${a.label}? A catch-up with no agenda.`;
  case 'sip':return ideaId==='tea'?`Make a ${a.choice==='cold'?'cold drink':a.choice==='tea'?'cup of tea':L} and actually enjoy it, sitting down.`:null;
 }
 return null;
}
