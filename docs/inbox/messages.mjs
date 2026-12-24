// Everything the invented customers say. Team numbers follow TEAMS in shift.mjs.
const group = (team, lines) => lines.map((l) => { const [text, english] = [l].flat(); return { team, text, english }; });

/** Messages that can turn up in a shift. */
export const POOL = [
  ...group(0, [
    'Do you have the blue kettle in stock?', 'Can I change my order from two chairs to three?', 'How much is the reading lamp?',
    'Is the grey sofa still available?', 'Does the rug come in a bigger size?', 'Is the bookshelf in stock in white?',
    'I want to order six dinner plates.', 'How much are the curtains for two windows?', 'Which colour is the stool in the photo?',
  ]),
  ...group(1, [
    'I paid, but the app still says pending.', 'Please send me a receipt for yesterday.', 'I was charged twice for one lamp.',
    'When will my refund reach me?', "Can I get an invoice in my company's name?", 'The payment page freezes at the last step.',
    'M-Pesa says it went through. Did you get it?', ['Nimelipa mara mbili, tafadhali nisaidie.', 'I have paid twice, please help me.'],
    'I was charged for an order I cancelled.', 'You took the money two times.',
  ]),
  ...group(2, [
    'Where is my parcel? It was due on Monday.', 'Can the driver come after five?', 'The rider went to the wrong gate.', 'Do you deliver to Kisumu?',
    'My parcel is marked as delivered, but I have nothing.', 'Can the rider leave it with the guard?', 'The driver has my old address.',
    ['Mzigo wangu uko wapi?', 'Where is my parcel?'], 'My order has not arrived.', 'I have waited at the gate since nine.',
  ]),
  ...group(3, [
    'Someone asked for my PIN and said they work for you.', 'Is this message from you, or is it a scam?', 'My lawyer will write to you.',
    'This is my third message. Nobody answers.', 'The shelf broke and my son was nearly hurt.', 'I am a reporter. Who can I speak to?',
    'Your staff shouted at my mother.', 'I want to speak to whoever is in charge.', 'A glass I bought from you cut my hand.',
  ]),
];

/** Yesterday's messages, for trying out rules. None of them turn up in a shift. */
export const YESTERDAY = [
  ...group(0, ['Do you have the green kettle in stock?', 'How much is the big mirror?', 'Can I add a pillow to my order?']),
  ...group(1, ['I paid this morning. Is it confirmed?', 'My order was charged to the wrong card.', 'Can you email the receipt again?']),
  ...group(2, ['Where is my parcel?', 'My order never came.', 'The driver called, but I missed it.']),
  ...group(3, ['Someone else knows my PIN.', 'I have written four times now.', 'The ladder broke while I was on it.']),
];

export const NAMES = ['Achieng', 'Brian', 'Wanjiru', 'Otieno', 'Halima', 'Kevin', 'Naliaka', 'Mutua', 'Zainab', 'Kiprono', 'Moraa', 'Juma', 'Atieno', 'Karanja', 'Nduta', 'Omar'];
export const CHANNELS = ['WhatsApp', 'WhatsApp', 'Email', 'Facebook', 'Instagram', 'X'];
