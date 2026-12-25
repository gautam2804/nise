import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import db, { DB_CLIENT, execBatch, query } from '../config/db.js';
import { getPdfPageCount } from '../services/pdfDrm.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CATEGORIES = [
  { code: '01', name: 'Textbooks', slug: 'textbooks', desc: 'Official Diploma in Industrial Safety (Semester II) Student Study Books.', priority: 1 },
  { code: '02', name: 'Handouts', slug: 'handouts', desc: 'Concise pocket guides and revision handouts for fire, electrical, and workplace safety.', priority: 1 },
  { code: '03', name: 'Training PPT', slug: 'training-ppt', desc: 'Unit-wise classroom & training PPT slide decks converted for DRM protected viewing.', priority: 1 },
  { code: '04', name: 'Safety Posters', slug: 'safety-posters', desc: 'High-impact workplace safety awareness visuals & hazard signage references.', priority: 0 },
  { code: '05', name: 'Checklists', slug: 'checklists', desc: 'Ready-to-use inspection, HIRA, scaffolding, and PPE compliance checklists.', priority: 1 },
  { code: '06', name: 'Forms & Templates', slug: 'forms-templates', desc: 'Standardized EHS permits, incident reporting, and safety audit forms.', priority: 0 },
  { code: '07', name: 'SOPs', slug: 'sops', desc: 'Standard Operating Procedures for high-risk industrial activities and LOTO.', priority: 1 },
  { code: '08', name: 'Articles', slug: 'articles', desc: 'Technical articles on ISO 45001, OSHA standards, and regulatory updates.', priority: 0 },
  { code: '09', name: 'Video Learning', slug: 'video-learning', desc: 'Structured safety demonstration study notes and video module companions.', priority: 0 },
  { code: '10', name: 'Online Courses', slug: 'online-courses', desc: 'Self-paced academic & industrial skill-building course workbooks.', priority: 0 },
  { code: '11', name: 'Question Banks', slug: 'question-banks', desc: 'Unit-wise Multiple Choice Question books with answer keys for Semester II exams.', priority: 1 },
  { code: '12', name: 'Safety Dictionary', slug: 'safety-dictionary', desc: 'A-Z industrial safety terminology, symbols, and regulatory abbreviations.', priority: 0 },
  { code: '13', name: 'Case Studies', slug: 'case-studies', desc: 'Real industrial accident investigations, root cause analysis, and lessons learned.', priority: 0 },
  { code: '14', name: 'Trainer Resources', slug: 'trainer-resources', desc: 'Facilitator manuals, session plans, and assessment rubrics for safety trainers.', priority: 0 },
  { code: '15', name: 'Corporate EHS Resources', slug: 'corporate-ehs-resources', desc: 'Enterprise EHS policy frameworks, ISO 45001/14001 audit kits & compliance packs.', priority: 0 },
  { code: '16', name: 'Marketing Materials', slug: 'marketing-materials', desc: 'Safety campaign kits, institutional brochures, and awareness flyers.', priority: 0 }
];

const CONSTRUCTION_SAFETY_MCQS = [
  { q: 'In India, the construction industry is the:', a: 'Smallest employer', b: 'Only government employer', c: 'Second largest employer after agriculture', d: 'Largest employer of doctors', ans: 'C', exp: 'Construction is India\'s second largest employer after agriculture.' },
  { q: 'The leading cause of fatal accidents in construction is:', a: 'Snake bites', b: 'Noise', c: 'Falls from height', d: 'Heat rash', ans: 'C', exp: 'Falls from height remain the number one cause of construction fatalities.' },
  { q: 'The ILO estimates that fatal accidents on construction sites worldwide every year number at least:', a: '600', b: '60,000', c: '60', d: '6,000,000', ans: 'B', exp: 'ILO estimates at least 60,000 fatal construction accidents annually worldwide.' },
  { q: 'Construction accidents in India are under-reported mainly because:', a: 'Many workers are unregistered and contractors do not report', b: 'Only doctors report accidents', c: 'Construction has no accidents', d: 'All accidents are reported online', ans: 'A', exp: 'Unorganized workforce registration and contractor non-reporting cause severe under-reporting.' },
  { q: 'Compensation and medical expenses paid after an accident are:', a: 'Overheads only', b: 'Direct costs', c: 'Hidden costs only', d: 'Indirect costs', ans: 'B', exp: 'Medical and statutory compensation bills are direct accident costs.' },
  { q: 'Lost working time, project delay and damaged equipment after an accident are mostly:', a: 'Profits', b: 'Direct insured costs', c: 'Indirect (hidden) costs', d: 'Taxes', ans: 'C', exp: 'Schedule delays, lost productivity, and equipment repair are indirect/hidden costs.' },
  { q: 'According to the "iceberg" idea, the indirect costs of accidents are usually:', a: 'Zero', b: 'Equal to wages', c: 'Less than the direct costs', d: 'Several times the direct costs', ans: 'D', exp: 'The hidden portion of the safety iceberg is typically several times larger than direct costs.' },
  { q: 'A socio-economic effect of a fatal accident on a worker\'s family is:', a: 'Higher family income', b: 'Loss of income and children leaving school', c: 'Lower expenses', d: 'More holidays', ans: 'B', exp: 'Loss of the primary earner leads to sudden income loss and educational disruption.' },
  { q: 'Workers who move from one state to another for construction work are called:', a: 'Trainees only', b: 'Apprentices', c: 'Permanent staff', d: 'Inter-state migrant workers', ans: 'D', exp: 'Workers relocating across state borders for employment are inter-state migrant workers.' },
  { q: 'A major disadvantage of migrant labour for safety is:', a: 'Lower turnover', b: 'Higher literacy', c: 'Better training', d: 'Language barrier in understanding instructions and signs', ans: 'D', exp: 'Language barriers hinder comprehension of safety briefings and warning signage.' },
  { q: 'An advantage of inter-state migrant labour for construction projects is:', a: 'Lower productivity', b: 'No need for safety', c: 'Higher wages for all', d: 'Large supply of labour for big projects', ans: 'D', exp: 'Inter-state mobility ensures large workforce availability for mega infrastructure projects.' },
  { q: 'Which Act specifically regulates safety, health, and welfare of construction workers in India?', a: 'Motor Vehicles Act', b: 'BOCW Act, 1996', c: 'Copyright Act', d: 'Companies Act', ans: 'B', exp: 'The Building and Other Construction Workers (BOCW) Act, 1996 governs site safety and welfare.' },
  { q: 'What is the mandatory minimum height above which fall protection is required on construction sites?', a: '0.5 meters', b: '1.8 meters (6 feet)', c: '6.0 meters', d: '10.0 meters', ans: 'B', exp: 'Work at or above 1.8 meters (6 ft) requires guardrails, nets, or full-body harnesses.' },
  { q: 'What does a GREEN tag on a construction scaffold signify?', a: 'Under dismantling', b: 'Incomplete — do not climb', c: 'Inspected and safe for use', d: 'Electrical hazard nearby', ans: 'C', exp: 'A Green Tag indicates the scaffold has passed competent inspection and is safe to use.' },
  { q: 'What is the required minimum height of a scaffold top guardrail?', a: '450 mm', b: '600 mm', c: '950 to 1150 mm', d: '2000 mm', ans: 'C', exp: 'Standard top guardrails are installed between 950 mm and 1150 mm above the platform.' },
  { q: 'A toe board along a scaffold platform primarily prevents:', a: 'Workers sleeping', b: 'Tools and materials from falling onto people below', c: 'Wind flow', d: 'Corrosion of pipes', ans: 'B', exp: '150 mm toe boards stop tools, bricks, or debris from kicking off the platform edge.' },
  { q: 'Before excavating a trench deeper than 1.5 meters, what hazard must be controlled?', a: 'Cave-in / soil collapse', b: 'Sunburn only', c: 'Lightning only', d: 'Noise only', ans: 'A', exp: 'Sloping, benching, or shoring is mandatory to prevent trench wall collapse (cave-in).' },
  { q: 'Spoil (excavated soil) should be kept at least how far back from the edge of an excavation?', a: '0.1 meter', b: '0.6 to 1.0 meter minimum', c: 'Right on the edge', d: 'Inside the trench', ans: 'B', exp: 'Keeping spoil at least 0.6–1.0 m away prevents surcharge load from collapsing the trench wall.' },
  { q: 'Underground cables and pipelines must be located before excavation using:', a: 'Random digging with an excavator', b: 'Utility drawings and cable locators + trial pits', c: 'Explosives', d: 'Water jetting only', ans: 'B', exp: 'Always verify utility maps, scan with locators, and hand-dig trial pits before mechanical digging.' },
  { q: 'A portable ladder should be positioned at what safe angle (base-to-height ratio)?', a: '1:1', b: '1:4 (75 degrees)', c: '1:10', d: 'Horizontal', ans: 'B', exp: 'The 4:1 rule places the ladder base 1 unit out for every 4 units of vertical height.' },
  { q: 'An extension ladder used to access a roof or scaffold landing must extend at least how far above the landing?', a: '0.1 m', b: '1.0 meter (3 feet)', c: '3.0 meters', d: 'Flush with landing', ans: 'B', exp: 'Extending 1 meter (at least 3 rungs) above the landing provides a safe handhold for stepping on/off.' },
  { q: 'What is the primary purpose of a safety net installed beneath elevated steel erection?', a: 'Catch falling debris and arrest worker falls', b: 'Shade workers from sun', c: 'Store cement bags', d: 'Decorate the building', ans: 'A', exp: 'Safety nets arrest falling workers and catch dropped objects before reaching lower levels.' },
  { q: 'During crane lifting operations, who is authorized to give signals to the crane operator?', a: 'Any passerby', b: 'Only the designated trained rigger/signalman', c: 'The security guard', d: 'Multiple workers simultaneously', ans: 'B', exp: 'Only one designated qualified signalman should direct the crane operator (except an emergency stop).' },
  { q: 'What should NEVER be done during a crane lifting operation?', a: 'Inspect slings before lift', b: 'Use tag lines to control load swing', c: 'Stand or walk underneath a suspended load', d: 'Check wind speed', ans: 'C', exp: 'Standing under a suspended load exposes workers to fatal crushing hazards if rigging fails.' },
  { q: 'Safety helmets used on construction sites must comply with which Indian Standard?', a: 'IS 2925', b: 'IS 456', c: 'IS 800', d: 'IS 1200', ans: 'A', exp: 'IS 2925 specifies requirements for industrial safety helmets in India.' },
  { q: 'Before concrete pouring onto formwork/shuttering, what inspection is mandatory?', a: 'Only paint color check', b: 'Props, bracing, base plates, and joint tightness check', c: 'No check needed', d: 'Window glass check', ans: 'B', exp: 'Formwork collapse during pouring is prevented by checking shoring props, bracing, and foundations.' },
  { q: 'In demolition work, the safest general sequence for multi-storey buildings is:', a: 'Bottom-up', b: 'Top-down, floor by floor', c: 'Random walls first', d: 'Columns before slabs', ans: 'B', exp: 'Controlled top-down demolition prevents uncontrolled structural collapse.' },
  { q: 'Hot work (welding/gas cutting) on a construction site requires:', a: 'Hot Work Permit, fire extinguisher, and fire watch', b: 'No precautions', c: 'Fuel drums nearby', d: 'Wet hands', ans: 'A', exp: 'Hot work permits ensure combustibles are cleared and fire watch/extinguishers are stationed.' },
  { q: 'Oxygen and acetylene gas cylinders during storage and use must always be kept:', a: 'Lying flat in mud', b: 'Upright and chained/secured on a trolley', c: 'In a closed unventilated box', d: 'Near open flames', ans: 'B', exp: 'Cylinders must remain upright and chained to prevent valve damage and acetone leakage.' },
  { q: 'Flashback arrestors on oxy-acetylene cutting sets are fitted to prevent:', a: 'Rusting of hoses', b: 'Flame traveling back into the hoses and cylinders', c: 'Gas freezing', d: 'Spark visibility', ans: 'B', exp: 'Flashback arrestors stop reverse flame propagation that could explode a cylinder.' },
  { q: 'Temporary electrical distribution boards on construction sites must be equipped with:', a: '30 mA RCCB / ELCB earth leakage protection', b: 'Copper wire bypasses', c: 'Open bare terminals', d: 'Wooden fuses', ans: 'A', exp: '30 mA RCCB/ELCB trips immediately on leakage, preventing fatal electric shock.' },
  { q: 'What is the maximum safe voltage typically recommended for handlamps inside damp confined trenches?', a: '440 V AC', b: '230 V AC', c: '24 V DC / Step-down low voltage', d: '11 kV', ans: 'C', exp: 'Extra-low voltage (24 V) minimizes electrocution risk in wet or conductive locations.' },
  { q: 'A Daily Toolbox Talk (TBT) on a construction site is conducted to:', a: 'Distribute salaries', b: 'Brief workers on day-specific hazards and safe work controls', c: 'Sell tools', d: 'Record attendance only', ans: 'B', exp: '5–10 minute TBTs keep daily task hazards and PPE controls fresh in workers\' minds.' },
  { q: 'First aid boxes at a construction site must be:', a: 'Locked with the manager\'s key', b: 'Clearly marked, accessible, and regularly replenished', c: 'Empty', d: 'Kept 5 km off-site', ans: 'B', exp: 'First-aid supplies must be immediately reachable during emergencies.' },
  { q: 'Near-miss reporting on a construction project helps management to:', a: 'Penalize workers', b: 'Identify and correct unsafe conditions before an injury occurs', c: 'Delay wages', d: 'Hide hazards', ans: 'B', exp: 'Near-misses serve as early warnings to fix hazards before serious accidents happen.' }
];

const ENGINEERING_SAFETY_MCQS = [
  { q: 'A machine guard is a physical barrier that:', a: 'Increases machine speed', b: 'Improves paint finish', c: 'Reduces electricity bills', d: 'Prevents contact with dangerous moving parts', ans: 'D', exp: 'Machine guards prevent operators from contacting hazardous moving parts.' },
  { q: 'On a lathe, press or saw, the area where the tool actually cuts, shapes or presses the material is called the point of operation. This is where:', a: 'The motor is mounted', b: 'Work is done on the material', c: 'The operator sits', d: 'The machine is painted', ans: 'B', exp: 'The point of operation is the exact zone where work is performed on the stock.' },
  { q: 'Belts, pulleys, gears and shafts are called:', a: 'Foundations', b: 'Power transmission parts', c: 'Controls', d: 'Point of operation', ans: 'B', exp: 'Belts, pulleys, gears, and shafts transmit mechanical energy from prime mover to point of operation.' },
  { q: 'Hair or clothing caught by a rotating shaft is an example of:', a: 'Ejection', b: 'Entanglement', c: 'Impact', d: 'Shearing', ans: 'B', exp: 'Rotating shafts and spindles wrap loose hair, jewelry, or clothing causing severe entanglement.' },
  { q: 'The hazard at the in-running point between two rolls is called a:', a: 'Nip point (drawing-in)', b: 'Shear point', c: 'Impact point', d: 'Flash point', ans: 'A', exp: 'Counter-rotating rollers create an in-running nip point that draws fingers/hands inward.' },
  { q: 'A guillotine blade moving past a fixed edge creates a:', a: 'Thermal hazard', b: 'Entanglement hazard', c: 'Noise hazard', d: 'Shearing hazard', ans: 'D', exp: 'Two edges moving past each other create a shearing (scissoring) amputation hazard.' },
  { q: 'A broken grinding wheel throwing pieces is an example of:', a: 'Crushing', b: 'Abrasion', c: 'Ejection', d: 'Entanglement', ans: 'C', exp: 'Shattered wheel fragments fly outward at high velocity—an ejection hazard.' },
  { q: 'The reciprocating ram of a shaping machine mainly causes:', a: 'Entanglement only', b: 'Chemical burns', c: 'Electrical shock', d: 'Impact and crushing', ans: 'D', exp: 'Reciprocating rams strike or trap body parts against fixed beds (impact/crushing).' },
  { q: 'A designer preparing a new guard for a belt drive should ensure a good guard does NOT:', a: 'Create new hazards such as sharp edges', b: 'Prevent contact', c: 'Allow safe lubrication', d: 'Be robust', ans: 'A', exp: 'A machine guard must never introduce sharp edges, pinch points, or new hazards.' },
  { q: 'To avoid removal of guards every time a machine needs oiling, lubrication points should preferably be placed:', a: 'On the floor', b: 'Outside the guard', c: 'Inside the guard', d: 'On the motor', ans: 'B', exp: 'External grease nipples allow safe lubrication without removing fixed guards.' },
  { q: 'Fencing of dangerous parts of machinery is required under the Factories Act, 1948:', a: 'Section 41', b: 'Section 88', c: 'Section 2', d: 'Section 21', ans: 'D', exp: 'Section 21 of the Factories Act, 1948 mandates secure fencing of dangerous machinery.' },
  { q: 'What is the primary purpose of an interlocked machine guard?', a: 'Increase vibration', b: 'Automatically stop/disable machine motion when the guard is opened', c: 'Save paint', d: 'Increase RPM', ans: 'B', exp: 'Interlocked guards cut power or prevent startup whenever the access door/guard is open.' },
  { q: 'Two-hand control devices on power presses protect operators by:', a: 'Requiring both hands on separate buttons away from the die during closure', b: 'Locking one hand', c: 'Increasing press speed', d: 'Removing foot pedals only', ans: 'A', exp: 'Both hands must stay on the dual palm buttons outside the danger zone during the stroke.' },
  { q: 'What does LOTO stand for during machine maintenance?', a: 'Lockout / Tagout', b: 'Logon / Turnoff', c: 'Load On / Take Off', d: 'Limit Output Torque', ans: 'A', exp: 'Lockout / Tagout isolates and locks all hazardous energy sources before servicing.' },
  { q: 'Before starting maintenance on a hydraulically powered press after LOTO, you must also:', a: 'Bleed/release stored hydraulic pressure and block the ram', b: 'Paint the tank', c: 'Oil the floor', d: 'Turn up pressure', ans: 'A', exp: 'Residual stored energy (hydraulic, pneumatic, gravity) must be bled or mechanically blocked.' },
  { q: 'On a pedestal bench grinder, the maximum gap between the work rest and the grinding wheel should not exceed:', a: '15 mm', b: '3 mm (1/8 inch)', c: '25 mm', d: '50 mm', ans: 'B', exp: 'A <= 3 mm gap prevents small workpieces from jamming between the rest and wheel.' },
  { q: 'Before mounting a new abrasive grinding wheel, what check should be performed?', a: 'Drop it on concrete', b: 'Perform a ring test to detect hidden cracks and verify max RPM rating', c: 'Soak in oil', d: 'Remove blotters', ans: 'B', exp: 'Tapping lightly (ring test) reveals cracks, and wheel RPM rating must exceed spindle RPM.' },
  { q: 'An emergency stop (E-Stop) push button on industrial machines must be colored:', a: 'Green on white', b: 'Red mushroom head on yellow background', c: 'Blue on grey', d: 'Black on brown', ans: 'B', exp: 'Standard E-Stop buttons are red mushroom-head actuators on a yellow backing.' },
  { q: 'Photoelectric light curtains protect press operators by:', a: 'Illuminating the shop', b: 'Stopping machine motion immediately if the infrared beam is broken', c: 'Heating the metal', d: 'Counting parts', ans: 'B', exp: 'Presence-sensing light curtains halt the cycle instantaneously if a hand enters the light zone.' },
  { q: 'Which section of the Factories Act covers safety of hoists and lifts?', a: 'Section 28', b: 'Section 11', c: 'Section 50', d: 'Section 99', ans: 'A', exp: 'Section 28 of the Factories Act deals with safe construction, examination, and guarding of hoists and lifts.' },
  { q: 'Safe Working Load (SWL) marked on a crane or chain sling indicates:', a: 'Weight of the crane itself', b: 'Maximum load the lifting gear is certified to lift safely', c: 'Minimum load', d: 'Shipping cost', ans: 'B', exp: 'SWL must never be exceeded during any lifting operation.' },
  { q: 'Forklift trucks operating in engineering workshops must:', a: 'Carry passengers on the forks', b: 'Keep forks lowered while traveling and sound horn at blind corners', c: 'Speed over ramps', d: 'Lift with one fork only', ans: 'B', exp: 'Lowering forks (10–15 cm) maintains stability and sounding horns warns pedestrians at intersections.' },
  { q: 'Compressed air used for cleaning machines or workbenches should NEVER be directed at:', a: 'Shielded chips', b: 'Human skin or clothing', c: 'Open air exhausts', d: 'Gauges', ans: 'B', exp: 'High-pressure air can penetrate skin causing fatal air embolism or blow metal chips into eyes.' },
  { q: 'In noise-intensive engineering shops (e.g., forging, press shop), hearing protection is mandatory when 8-hour TWA exceeds:', a: '40 dB(A)', b: '85 dB(A)', c: '20 dB(A)', d: '50 dB(A)', ans: 'B', exp: 'Exposure at or above 85 dB(A) requires hearing conservation controls and earplugs/earmuffs.' },
  { q: 'During arc welding in an engineering industry, welders require eye protection with:', a: 'Clear reading glasses', b: 'Proper shade filter lens (typically Shade 10–12) to block UV/IR radiation', c: 'Sunglasses', d: 'No shield', ans: 'B', exp: 'Welding filter lenses prevent arc-eye (photokeratitis) caused by intense UV radiation.' },
  { q: 'What is the purpose of earthing/grounding metallic frames of industrial machines?', a: 'Save electricity', b: 'Safely conduct fault current to earth and trip protective breakers', c: 'Increase motor torque', d: 'Prevent rust', ans: 'B', exp: 'Proper equipment earthing prevents lethal touch voltage on machine enclosures during insulation faults.' },
  { q: 'When handling sharp sheet metal plates in a stamping shop, workers must wear:', a: 'Cotton wool gloves', b: 'Cut-resistant Kevlar/leather safety gloves and wrist guards', c: 'Bare hands', d: 'Rubber dish gloves', ans: 'B', exp: 'Cut-resistant gloves prevent deep lacerations from sheared sheet edges and burrs.' },
  { q: 'In a foundry or heat-treatment shop, molten metal splash hazards require:', a: 'Nylon shirts', b: 'Aluminized heat-resistant apron, face shield, and foundry boots', c: 'Sandals', d: 'Polyester jackets', ans: 'B', exp: 'Synthetic fabrics melt onto skin; aluminized/flame-retardant PPE deflects molten metal splashes.' },
  { q: 'Boiler and pressure vessel safety relies critically on periodic testing of:', a: 'External paint', b: 'Safety relief valves, pressure gauges, and water level indicators', c: 'Floor tiles', d: 'Door hinges', ans: 'B', exp: 'Functional safety valves prevent catastrophic overpressure explosions.' },
  { q: 'What does "zero energy state" mean before entering a robotic welding cell?', a: 'Robot is sleeping', b: 'All electrical, pneumatic, hydraulic, and kinetic energy sources are isolated and verified', c: 'Lights are off', d: 'Door is propped open', ans: 'B', exp: 'Zero energy verification ensures no unexpected robot or actuator movement can occur.' },
  { q: 'Under the Factories Act Section 23, young persons are prohibited from working on dangerous machines unless:', a: 'They ask nicely', b: 'They are fully instructed on dangers, trained, and supervised by an experienced person', c: 'They wear a cap', d: 'During night shift', ans: 'B', exp: 'Section 23 strictly restricts young persons on dangerous machines without full instruction and supervision.' },
  { q: 'What is the safest method to feed small blanks into a mechanical power press?', a: 'Bare fingers', b: 'Magnetic lifters, tongs, or automatic slide feeds', c: 'Wooden stick held near die', d: 'Foot pedal only', ans: 'B', exp: 'Hand-feeding tools keep the operator\'s fingers completely out of the press die zone.' },
  { q: 'Good industrial housekeeping (5S) directly reduces:', a: 'Slips, trips, fire load, and material-handling injuries', b: 'Product quality', c: 'Machine lifespan', d: 'Safety awareness', ans: 'A', exp: 'Clear aisles, organized tool shadow-boards, and spill control drastically reduce shop-floor accidents.' },
  { q: 'Which ISO standard specifies requirements for an Occupational Health & Safety Management System in engineering plants?', a: 'ISO 9001', b: 'ISO 14001', c: 'ISO 45001:2018', d: 'ISO 50001', ans: 'C', exp: 'ISO 45001:2018 is the global OH&S Management System standard.' },
  { q: 'Which of the following is a primary benefit of workplace safety in engineering industries?', a: 'Increases machine breakdowns', b: 'Reduces injuries, downtime, and occupational illnesses', c: 'Slows production permanently', d: 'Increases compensation payouts', ans: 'B', exp: 'Proactive engineering safety protects workers while improving reliability and operational efficiency.' }
];

const REAL_MATERIALS = [
  // === Subject 28214: Construction Safety ===
  {
    cat: 'textbooks',
    title: 'Construction Safety (Sub Code: 28214) — Student Study Book',
    slug: 'construction-safety-28214-study-book',
    short: 'Diploma in Industrial Safety (Semester II) Student Study Book covering construction management, scaffolding, excavation, rigging & site safety.',
    full: 'Official NISE Student Study Notes for Diploma in Industrial Safety (Semester II) — Subject: Construction Safety (Subject Code: 28214). Complete 147-page illustrated edition.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Study Book (PDF)',
    price: 499,
    origPrice: 699,
    preview: 5,
    days: 365,
    file: 'Book_6_Construction_Safety_28214.pdf',
    defaultPages: 147,
    color: '#1D4ED8',
    featured: 1,
    unlockDemo: true
  },
  {
    cat: 'question-banks',
    title: 'Construction Safety (Sub Code: 28214) — MCQ Question Bank',
    slug: 'construction-safety-28214-mcq-book',
    short: 'Unit-wise Multiple Choice Questions with verified answer keys for Construction Safety (28214) Semester II exams.',
    full: 'NISE unit-by-unit MCQ practice book for Subject Code 28214 (Construction Safety), aligned with the 35-question / 70-mark mock test format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'MCQ Book (PDF)',
    price: 299,
    origPrice: 399,
    preview: 5,
    days: 365,
    file: 'MCQ_Book_6_Construction_Safety_28214.pdf',
    defaultPages: 78,
    color: '#EA580C',
    featured: 1,
    unlockDemo: true
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 1 PPT — Labour Challenges & Construction Management Systems',
    slug: '28214-unit-1-labour-challenges-construction-management-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 1: socio-economic challenges, migrant labour & site management systems.',
    full: 'Official NISE classroom & self-study Training PPT deck for Diploma in Industrial Safety (Semester II), Subject 28214 Unit 1 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-1_Labour-Challenges-and-Construction-Management-Systems.pdf',
    defaultPages: 143,
    color: '#2563EB',
    featured: 1,
    unlockDemo: true
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 2 PPT — Construction Safety: A Quantitative Approach',
    slug: '28214-unit-2-construction-safety-quantitative-approach-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 2: safety metrics, frequency/severity rates & quantitative risk evaluation.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28214 Unit 2 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-2_Construction-Safety-a-Quantitative-Approach.pdf',
    defaultPages: 143,
    color: '#2563EB',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 3 PPT — Construction Equipment Safety',
    slug: '28214-unit-3-construction-equipment-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 3: cranes, hoists, earthmoving machinery & rigging safety.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28214 Unit 3 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-3_Construction-Equipment.pdf',
    defaultPages: 141,
    color: '#2563EB',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 4 PPT — Demolition, Excavation, Tunnelling & Piling',
    slug: '28214-unit-4-demolition-excavation-tunnelling-piling-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 4: trench shoring, demolition sequences, tunnelling & piling safety.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28214 Unit 4 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-4_Demolition-Excavation-Tunnelling-and-Piling.pdf',
    defaultPages: 146,
    color: '#2563EB',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 5 PPT — Vital Aspects of Construction Engineering',
    slug: '28214-unit-5-vital-aspects-construction-engineering-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 5: scaffolding, formwork, concrete pouring & work at height.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28214 Unit 5 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-5_Vital-Aspects-of-Construction-Engineering.pdf',
    defaultPages: 174,
    color: '#2563EB',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28214 Unit 6 PPT — Accident Reporting and Investigation',
    slug: '28214-unit-6-accident-reporting-investigation-ppt',
    short: 'Semester II Training PPT deck for Construction Safety (28214) Unit 6: incident investigation, root cause analysis & statutory reporting.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28214 Unit 6 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28214',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28214_Unit-6_Accident-Reporting-and-Investigation.pdf',
    defaultPages: 150,
    color: '#2563EB',
    featured: 0,
    unlockDemo: false
  },

  // === Subject 28215: Safety In Engineering Industries ===
  {
    cat: 'textbooks',
    title: 'Safety In Engineering Industries (Sub Code: 28215) — Student Study Book',
    slug: 'safety-in-engineering-industries-28215-study-book',
    short: 'Diploma in Industrial Safety (Semester II) Student Study Book covering machine guarding, LOTO, presses, grinding, lifting & factory compliance.',
    full: 'Official NISE Student Study Notes for Diploma in Industrial Safety (Semester II) — Subject: Safety In Engineering Industries (Subject Code: 28215). Complete 162-page edition.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Study Book (PDF)',
    price: 499,
    origPrice: 699,
    preview: 5,
    days: 365,
    file: 'Book_7_Safety_in_Engineering_Industries_28215.pdf',
    defaultPages: 162,
    color: '#4D0AA4',
    featured: 1,
    unlockDemo: false
  },
  {
    cat: 'question-banks',
    title: 'Safety In Engineering Industries (Sub Code: 28215) — MCQ Question Bank',
    slug: 'safety-in-engineering-industries-28215-mcq-book',
    short: 'Unit-wise Multiple Choice Questions with answer keys for Safety In Engineering Industries (28215) Semester II exams.',
    full: 'NISE unit-by-unit MCQ practice book for Subject Code 28215 (Safety In Engineering Industries). Ideal preparation for online mock tests.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'MCQ Book (PDF)',
    price: 299,
    origPrice: 399,
    preview: 5,
    days: 365,
    file: 'MCQ_Book_7_Safety_in_Engineering_Industries_28215.pdf',
    defaultPages: 73,
    color: '#0F766E',
    featured: 1,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28215 Unit 2 PPT — Material Handling and Storage',
    slug: '28215-unit-2-material-handling-and-storage-ppt',
    short: 'Semester II Training PPT deck for Safety In Engineering Industries (28215) Unit 2: forklifts, cranes, slings & warehouse stacking safety.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28215 Unit 2 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28215_Unit-2_Material-Handling-and-Storage.pdf',
    defaultPages: 143,
    color: '#6D28D9',
    featured: 1,
    unlockDemo: true
  },
  {
    cat: 'training-ppt',
    title: '28215 Unit 3 PPT — Plant Layout, Housekeeping, Boilers & Thermic Fluid Heaters',
    slug: '28215-unit-3-plant-layout-housekeeping-boilers-ppt',
    short: 'Semester II Training PPT deck for Subject 28215 Unit 3: 5S housekeeping, ergonomic plant layout, boiler & thermic fluid heater safety.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28215 Unit 3 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28215_Unit-3_Plant-Layout-Housekeeping-Boilers-and-Thermic-Fluid-Heaters.pdf',
    defaultPages: 143,
    color: '#6D28D9',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28215 Unit 4 PPT — Electrical Hazards, Static & Lightning',
    slug: '28215-unit-4-electrical-hazards-static-lightning-ppt',
    short: 'Semester II Training PPT deck for Subject 28215 Unit 4: shock protection, earthing, static electricity & lightning arrestors.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28215 Unit 4 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28215_Unit-4_Electrical-Hazards-Static-and-Lightning.pdf',
    defaultPages: 145,
    color: '#6D28D9',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28215 Unit 5 PPT — Safety in Engineering Industries',
    slug: '28215-unit-5-safety-in-engineering-industries-ppt',
    short: 'Semester II Training PPT deck for Subject 28215 Unit 5: foundry, forging, welding, press shop & industrial process controls.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28215 Unit 5 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28215_Unit-5_Safety-in-Engineering-Industries.pdf',
    defaultPages: 143,
    color: '#6D28D9',
    featured: 0,
    unlockDemo: false
  },
  {
    cat: 'training-ppt',
    title: '28215 Unit 6 PPT — DT, NDT, Heat Treatment & Service Sectors',
    slug: '28215-unit-6-dt-ndt-heat-treatment-service-sectors-ppt',
    short: 'Semester II Training PPT deck for Subject 28215 Unit 6: destructive & non-destructive testing, heat treatment & service sector safety.',
    full: 'Official NISE classroom & self-study Training PPT deck for Subject 28215 Unit 6 — delivered in DRM-protected slide format.',
    pillar: 'MSBTE',
    course: 'ADIS',
    semester: 'Semester II',
    subjectCode: '28215',
    type: 'Training PPT (Slides)',
    price: 199,
    origPrice: 299,
    preview: 5,
    days: 365,
    file: 'NISE_28215_Unit-6_DT-NDT-Heat-Treatment-and-Service-Sectors.pdf',
    defaultPages: 142,
    color: '#6D28D9',
    featured: 0,
    unlockDemo: false
  }
];

export async function runSeed({ onlyIfEmpty = false } = {}) {
  const schemaFile = DB_CLIENT === 'mysql' ? 'schema.sql' : 'schema.sqlite.sql';
  const schemaPath = path.join(__dirname, schemaFile);
  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await execBatch(schemaSql);

  // Ensure newer columns exist when migrating an already-created database
  try {
    await query('SELECT device_id FROM user_sessions LIMIT 1');
  } catch {
    await query('ALTER TABLE user_sessions ADD COLUMN device_id INTEGER DEFAULT NULL').catch(() => {});
  }
  try {
    await query('SELECT display_order, option_order FROM exam_answers LIMIT 1');
  } catch {
    await query('ALTER TABLE exam_answers ADD COLUMN display_order INTEGER NOT NULL DEFAULT 0').catch(() => {});
    await query("ALTER TABLE exam_answers ADD COLUMN option_order VARCHAR(4) NOT NULL DEFAULT 'ABCD'").catch(() => {});
  }
  try {
    await query('SELECT obtained_marks, total_marks, passed, expires_at FROM exam_attempts LIMIT 1');
  } catch {
    await query('ALTER TABLE exam_attempts ADD COLUMN obtained_marks INTEGER NOT NULL DEFAULT 0').catch(() => {});
    await query('ALTER TABLE exam_attempts ADD COLUMN total_marks INTEGER NOT NULL DEFAULT 70').catch(() => {});
    await query('ALTER TABLE exam_attempts ADD COLUMN passed INTEGER NOT NULL DEFAULT 0').catch(() => {});
    await query('ALTER TABLE exam_attempts ADD COLUMN expires_at DATETIME DEFAULT NULL').catch(() => {});
    await query(
      "UPDATE exam_attempts SET obtained_marks = correct_count * 2, total_marks = CASE WHEN total_questions > 0 THEN total_questions * 2 ELSE 70 END, passed = CASE WHEN score_percent >= 40 THEN 1 ELSE 0 END WHERE status = 'SUBMITTED'"
    ).catch(() => {});
  }
  try {
    await query('SELECT payment_method_detail FROM orders LIMIT 1');
  } catch {
    await query("ALTER TABLE orders ADD COLUMN payment_method_detail VARCHAR(150) DEFAULT ''").catch(() => {});
    if (DB_CLIENT === 'mysql') {
      await query("ALTER TABLE orders MODIFY COLUMN payment_method VARCHAR(50) NOT NULL DEFAULT 'UPI'").catch(() => {});
    }
  }

  if (onlyIfEmpty) {
    const existingUsers = await query('SELECT COUNT(*) AS cnt FROM users');
    if (existingUsers[0]?.cnt > 0) {
      return { skipped: true };
    }
  }

  console.log(`Seeding ${DB_CLIENT === 'mysql' ? 'MySQL' : 'Local SQLite'} database with exact 15 client resources...`);

  const adminPassword = process.env.ADMIN_PASSWORD || 'Nise@Plan2027';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await query(
    `INSERT INTO users (student_code, full_name, email, mobile, course_track, city, password_hash, role, max_devices)
     VALUES ('ADMIN', 'Admin', 'admin@niseskill.com', '9858616158', 'Admin', 'Mumbai', ?, 'admin', 5)
     ON DUPLICATE KEY UPDATE student_code = VALUES(student_code), full_name = VALUES(full_name), password_hash = VALUES(password_hash), role = 'admin'`,
    [adminHash]
  );

  for (let i = 0; i < CATEGORIES.length; i += 1) {
    const c = CATEGORIES[i];
    await query(
      `INSERT INTO categories (code, name, slug, description, sort_order, is_priority)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), sort_order = VALUES(sort_order), is_priority = VALUES(is_priority)`,
      [c.code, c.name, c.slug, c.desc, i + 1, c.priority]
    );
  }

  const catRows = await query('SELECT id, slug FROM categories');
  const catMap = Object.fromEntries(catRows.map((r) => [r.slug, r.id]));

  // Remove any previously seeded extra/dummy materials not in REAL_MATERIALS
  const realSlugs = REAL_MATERIALS.map((m) => m.slug);
  const existingMats = await query('SELECT id, slug FROM materials');
  for (const em of existingMats) {
    if (!realSlugs.includes(em.slug)) {
      await query('DELETE FROM user_licenses WHERE material_id = ?', [em.id]);
      await query('DELETE FROM cart_items WHERE material_id = ?', [em.id]);
      await query('DELETE FROM order_items WHERE material_id = ?', [em.id]);
      await query('DELETE FROM materials WHERE id = ?', [em.id]);
    }
  }

  for (const m of REAL_MATERIALS) {
    let pages = m.defaultPages;
    try {
      pages = await getPdfPageCount(m.file);
    } catch {
      // keep defaultPages if PDF not converted yet
    }

    await query(
      `INSERT INTO materials
       (category_id, title, slug, short_description, full_description, pillar, msbte_course, semester, subject_code,
        material_type, language, page_count, price_inr, original_price_inr, preview_pages, license_days, file_path, cover_color, is_featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'English', ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         category_id = VALUES(category_id), title = VALUES(title), short_description = VALUES(short_description),
         full_description = VALUES(full_description), semester = VALUES(semester), subject_code = VALUES(subject_code),
         material_type = VALUES(material_type), page_count = VALUES(page_count), price_inr = VALUES(price_inr),
         file_path = VALUES(file_path), cover_color = VALUES(cover_color), is_featured = VALUES(is_featured)`,
      [
        catMap[m.cat], m.title, m.slug, m.short, m.full, m.pillar, m.course, m.semester, m.subjectCode,
        m.type, pages, m.price, m.origPrice, m.preview, m.days, m.file, m.color, m.featured
      ]
    );
  }

  // Clean production baseline: no pre-seeded test student or sample licenses.

  // Remove old dummy sample PDFs if present in storage/materials
  for (const oldFile of [
    'sample-scaffolding-ppt.pdf',
    'sample-hira-checklist.pdf',
    'sample-confined-space-sop.pdf',
    'sample-industrial-safety-textbook.pdf',
    'sample-fire-safety-handout.pdf',
    'sample-mcq-question-bank.pdf'
  ]) {
    await fs.unlink(path.resolve(__dirname, '../../storage/materials', oldFile)).catch(() => {});
  }

  // Seed 18 Mock Tests (9 for 28214 + 9 for 28215, 35 Qs x 2 Marks = 70 Marks)
  const mockSpecs = [];
  for (let n = 1; n <= 9; n += 1) {
    mockSpecs.push({
      title: `Construction Safety (28214) — Mock Test ${String(n).padStart(2, '0')}`,
      slug: `construction-safety-28214-mock-${n}`,
      course: 'ADIS',
      subjectCode: '28214',
      subjectName: 'Construction Safety',
      questions: CONSTRUCTION_SAFETY_MCQS
    });
  }
  for (let n = 1; n <= 9; n += 1) {
    mockSpecs.push({
      title: `Safety In Engineering Industries (28215) — Mock Test ${String(n).padStart(2, '0')}`,
      slug: `engineering-safety-28215-mock-${n}`,
      course: 'ADIS',
      subjectCode: '28215',
      subjectName: 'Safety In Engineering Industries',
      questions: ENGINEERING_SAFETY_MCQS
    });
  }

  for (let idx = 0; idx < mockSpecs.length; idx += 1) {
    const mt = mockSpecs[idx];
    const desc = `Diploma in Industrial Safety (Semester II) • ${mt.subjectName} (${mt.subjectCode}) • 35 Questions × 2 Marks = 70 Marks.`;
    await query(
      `INSERT INTO mock_tests
       (title, slug, course_code, subject_code, subject_name, semester, description, duration_minutes, marks_per_question, total_marks, question_target, passing_percent, is_free)
       VALUES (?, ?, ?, ?, ?, 'Semester II', ?, 45, 2, 70, 35, 40, 1)
       ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description), marks_per_question = 2, total_marks = 70, question_target = 35`,
      [mt.title, mt.slug, mt.course, mt.subjectCode, mt.subjectName, desc]
    );
    const mtRows = await query('SELECT id FROM mock_tests WHERE slug = ? LIMIT 1', [mt.slug]);
    const examId = mtRows[0].id;
    const existingQ = await query('SELECT COUNT(*) AS cnt FROM mock_questions WHERE mock_test_id = ?', [examId]);
    if (existingQ[0].cnt === 0) {
      const offset = (idx * 3) % mt.questions.length;
      const ordered = [...mt.questions.slice(offset), ...mt.questions.slice(0, offset)];
      for (let i = 0; i < ordered.length; i += 1) {
        const q = ordered[i];
        await query(
          `INSERT INTO mock_questions (mock_test_id, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [examId, q.q, q.a, q.b, q.c, q.d, q.ans, q.exp, i + 1]
        );
      }
    }
  }

  console.log('Database seeded cleanly with 15 real materials (4 PDFs + 11 PPTs) + 18 Mock Tests!');
  return { skipped: false };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runSeed()
    .then(() => db.end())
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
