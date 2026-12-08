// Gift ideas Bear can prepare when she asks ("Want a few ideas for each?" after she lists who's on her Christmas list).
// Deterministic and honest: common starting points by who the person is to her (teacher, Mum, a child, a friend), from what
// she has told Bear, never researched products, prices or stock, and never a claim about what someone likes.
import type {Profile} from '../domain/types.ts';
import {systemById} from './catalogue.ts';

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const IDEAS:Record<string,string[]>={
 teacher:['A card the kids write themselves','A voucher for a local café','A plant or flowers','A contribution to a class group gift'],
 mum:['A framed family photo','A day out together','A hamper of her favourite treats','A plant for the garden','A massage or facial voucher'],
 dad:['A framed family photo','A day out together','A hamper of his favourite treats','A book by an author he likes','A voucher for something he enjoys'],
 grandparent:['A framed photo of the grandkids','A calendar of family photos','A visit or day out together','Something the kids made'],
 partner:['A dinner out, just the two of you','An experience to share','Something for a hobby they love','A night off, sorted'],
 child:['A book series to start','Art and craft supplies','A family board game','Something for outside (a scooter, ball or kite)','A building set'],
 other:['Something homemade (biscuits or jam)','A candle or a nice hand cream','A plant','A voucher for a local café'],
};
const ROLE:[RegExp,string][]=[
 [/\b(teacher|coach|educator|support staff|aide|tutor)\b/,'teacher'],[/\b(grandma|grandpa|nan|nanna|nana|pop|poppa|granny|grandad|grandparents?|oma|opa|nonna|nonno)\b/,'grandparent'],
 [/\b(mum|mom|mother|mama|mother in law)\b/,'mum'],[/\b(dad|father|papa|father in law)\b/,'dad'],[/\b(husband|wife|partner|hubby|boyfriend|girlfriend)\b/,'partner'],
 [/\b(son|daughter|kids?|children|baby|nephew|niece|grandson|granddaughter)\b/,'child'],
];
// Who someone is to her: the words she used first, then what she told Bear about her family.
export function whoIs(name:string,p:Pick<Profile,'people'|'family'|'knownPeople'>):string{
 const n=norm(name);for(const [re,k] of ROLE)if(re.test(n))return k;
 const has=(xs:{name:string}[]|undefined)=>(xs||[]).find(x=>norm(x.name)===n);
 const person=has(p.people as {name:string;role:string}[]) as {role:string}|undefined;const fam=has(p.family as {name:string;relation:string}[]) as {relation:string}|undefined;
 const role=person?.role||fam?.relation||(has(p.knownPeople as {name:string;role:string}[]) as {role:string}|undefined)?.role||'';
 if(/child/.test(role))return 'child';if(/partner/.test(role))return 'partner';if(/teacher|coach/.test(role))return 'teacher';
 return 'other';
}
export function giftIdeas(names:string[],p:Pick<Profile,'people'|'family'|'knownPeople'>):{name:string;who:string;ideas:string[]}[]{
 return names.map(name=>{const who=whoIs(name,p);return {name,who,ideas:(IDEAS[who]||IDEAS.other).slice(0,3)};});
}
export const TEACHER_EXTRA=systemById('127')?.items||[];
