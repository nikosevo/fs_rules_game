// Topic tests shown in the "Tests" menu.
// A question belongs to a topic if its section/chapter is listed in `sections`
// (exact section like "T 11.6", or a whole chapter like "IN 3"),
// OR its question/answer text matches `match`.
// Add a topic here and it appears in the menu automatically.
window.FS_TOPICS = [
  { id: "bspd",       name: "BSPD",                      desc: "Brake System Plausibility Device",          sections: ["T 11.6"],                               match: /\bBSPD\b/i },
  { id: "imd",        name: "IMD",                       desc: "Insulation monitoring",                     sections: ["EV 6.3"],                               match: /\bIMD\b/i },
  { id: "sdc",        name: "Shutdown circuit",          desc: "SDC, master switches, buttons, inertia",    sections: ["EV 6.1", "EV 6.2", "T 11.2", "T 11.3", "T 11.4", "T 11.5"], match: /\bSDC\b|shutdown circuit/i },
  { id: "tsal",       name: "TSAL & status lights",      desc: "Tractive system active light, SSL",        sections: ["EV 4.10", "T 11.10"],                   match: /\bTSAL\b/i },
  { id: "activation", name: "TS activation & R2D",       desc: "AIRs, pre-charge, activation, R2D sound",   sections: ["EV 4.11", "EV 4.12", "EV 5.6", "EV 5.7"], match: /pre-?charge/i },
  { id: "accumulator",name: "Accumulator",               desc: "Cells, config, container, inspection",     sections: ["EV 5.1", "EV 5.2", "EV 5.3", "EV 5.4", "EV 5.5", "IN 3", "A 6.11"] },
  { id: "ams",        name: "AMS",                       desc: "Accumulator management system",             sections: ["EV 5.8"],                               match: /\bAMS\b/ },
  { id: "hvd",        name: "HVD, TSMP & discharge",     desc: "Disconnect, measuring points, discharge",   sections: ["EV 4.7", "EV 4.8", "EV 4.9"],           match: /\bHVD\b|\bTSMP\b/ },
  { id: "apps",       name: "APPS & critical signals",   desc: "Pedal sensors, SCS, brake switches",        sections: ["T 11.8", "T 11.9", "T 6.2"],            match: /\bAPPS\b/ },
  { id: "insulation", name: "Insulation & separation",   desc: "TS/LVS separation, wiring, enclosures",     sections: ["EV 4.1", "EV 4.2", "EV 4.3", "EV 4.4", "EV 4.5", "T 4.8"] },
  { id: "grounding",  name: "Grounding & overcurrent",   desc: "Grounding, fusing",                         sections: ["EV 3.1", "EV 3.2"] },
  { id: "lv",         name: "Low voltage system",        desc: "LVS, LV batteries, fans, sensors",          sections: ["T 11.1", "T 11.7", "T 11.11", "T 11.12"] },
  { id: "power",      name: "Powertrain & data logger",  desc: "Motors, 80 kW limit, energy meter",         sections: ["EV 2.1", "EV 2.2", "EV 4.6"] },
  { id: "charging",   name: "Charging & hand cart",      desc: "Chargers, charging SDC, TSAC cart",         sections: ["EV 7.1", "EV 7.2", "EV 8.1", "A 6.12"] },
  { id: "safety",     name: "Safe working & ESO",        desc: "ESO, working on TS, vehicle movement",      sections: ["A 4.3", "A 6.6", "A 6.9", "A 6.10", "D 7.5"] },
  { id: "inspection", name: "Inspection",                desc: "Electrical, rain, brake, post inspection",  sections: ["IN 4", "IN 9", "IN 11", "IN 12", "EV 9.1"] },
];
