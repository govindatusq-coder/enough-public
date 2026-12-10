// Vocabulary for the synthetic benchmark: everyday words, organisations and people for working women in Australia, Canada and
// the United States. All names and places are invented or generic; nothing here comes from real users.
// The holdout uses a separate pool (HOLDOUT_*), so holdout cases never share names, clubs or places with dev/validation.

export const LOCALES={
 AU:{tz:'Australia/Sydney',country:'AU',mum:'Mum',mom:'mum',school:'school',kindy:'kindy',daycare:'childcare',rego:'car rego',
  health:'Medicare',gp:'GP',pharmacy:'chemist',grocer:'Woolies',hardware:'Bunnings',post:'Australia Post',tax:'tax return',taxOffice:'ATO',
  licence:'driver’s licence',holidays:'school holidays',uniform:'school uniform',canteen:'canteen order',footy:'footy',rubbish:'bins',
  council:'council',bill:['electricity bill','water bill','council rates','phone bill','internet bill'],
  regions:[['Parramatta','NSW'],['Geelong','VIC'],['Toowoomba','QLD'],['Fremantle','WA'],['Glenelg','SA'],['Hobart','TAS']]},
 CA:{tz:'America/Toronto',country:'CA',mum:'Mom',mom:'mom',school:'school',kindy:'kindergarten',daycare:'daycare',rego:'licence plate sticker',
  health:'OHIP',gp:'family doctor',pharmacy:'pharmacy',grocer:'Loblaws',hardware:'Canadian Tire',post:'Canada Post',tax:'tax return',taxOffice:'CRA',
  licence:'driver’s licence',holidays:'March break',uniform:'gym clothes',canteen:'hot lunch order',footy:'hockey',rubbish:'garbage and recycling',
  council:'city',bill:['hydro bill','water bill','property tax','cell phone bill','internet bill'],
  regions:[['Mississauga','ON'],['Kelowna','BC'],['Halifax','NS'],['Calgary','AB'],['Gatineau','QC'],['Saskatoon','SK']]},
 US:{tz:'America/Chicago',country:'US',mum:'Mom',mom:'mom',school:'school',kindy:'kindergarten',daycare:'daycare',rego:'car registration',
  health:'insurance',gp:'pediatrician',pharmacy:'pharmacy',grocer:'Target',hardware:'Home Depot',post:'the post office',tax:'taxes',taxOffice:'IRS',
  licence:'driver’s license',holidays:'spring break',uniform:'gym clothes',canteen:'lunch account',footy:'soccer',rubbish:'trash',
  council:'city',bill:['electric bill','water bill','property tax','phone bill','internet bill'],
  regions:[['Naperville','IL'],['Plano','TX'],['Boise','ID'],['Raleigh','NC'],['Tacoma','WA'],['Dayton','OH']]},
};
export const KIDS=['Mia','Noah','Ava','Leo','Isla','Ethan','Zoe','Oliver','Ruby','Lucas','Chloe','Max'];
export const PARTNERS=['Dan','Sam','Chris','Alex','Ben','Jordan'];
export const COLLEAGUES=['Priya','Gavin','Marcus','Helen','Tom','Aisha','Raj','Kate'];
export const FRIENDS=['Jess','Emma','Sarah','Lauren','Nicole','Hannah'];
export const CLUBS=['Rebels','Hornets','Eagles','Comets','Wildcats','Falcons'];
export const PETS=['Biscuit','Luna','Milo','Pepper'];

// Separate pools for the holdout: never used by dev or validation.
export const HOLDOUT_KIDS=['Harper','Archie','Matilda','Hugo','Elsie','Felix','Ivy','Jasper'];
export const HOLDOUT_PARTNERS=['Matt','Ryan','Luke','Nate'];
export const HOLDOUT_COLLEAGUES=['Deepa','Callum','Yusuf','Bronwyn','Marisol'];
export const HOLDOUT_FRIENDS=['Tegan','Brooke','Imogen','Carly'];
export const HOLDOUT_CLUBS=['Panthers','Storm','Kookaburras','Mustangs'];
export const HOLDOUT_PETS=['Waffles','Juniper','Ziggy'];
