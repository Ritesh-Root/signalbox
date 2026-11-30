// Demo venue for the MVP. Zone coordinates are on a 1000 x 600 venue map.
export function seed() {
  return {
    event: { name: 'Convocation 2027 · Main Campus' },
    zones: [
      { id: 'Z1', name: 'Main Hall', x: 30, y: 30, w: 420, h: 250, capacity: 3000, count: 2350, supervisorId: 'S1' },
      { id: 'Z2', name: 'Food Court', x: 480, y: 30, w: 320, h: 250, capacity: 1200, count: 900, supervisorId: 'S1' },
      { id: 'Z3', name: 'Parking', x: 30, y: 320, w: 420, h: 250, capacity: 2500, count: 1000, supervisorId: 'S2' },
      { id: 'Z4', name: 'Stage Lawn', x: 480, y: 320, w: 320, h: 250, capacity: 4000, count: 2500, supervisorId: 'S2' },
      { id: 'Z5', name: 'Gate 1 Plaza', x: 830, y: 30, w: 140, h: 330, capacity: 1500, count: 300, supervisorId: 'S2' },
      { id: 'Z6', name: 'Medical Post', x: 830, y: 390, w: 140, h: 180, capacity: 60, count: 8, supervisorId: 'S2' },
    ],
    responders: [
      { id: 'M1', name: 'Med team 1', role: 'medic', zoneId: 'Z6' },
      { id: 'M2', name: 'Med team 2', role: 'medic', zoneId: 'Z1' },
      { id: 'G1', name: 'Security A', role: 'security', zoneId: 'Z5' },
      { id: 'G2', name: 'Security B', role: 'security', zoneId: 'Z2' },
      { id: 'F1', name: 'Fire warden', role: 'fire', zoneId: 'Z4' },
      { id: 'V1', name: 'Volunteer Asha', role: 'volunteer', zoneId: 'Z1' },
      { id: 'V2', name: 'Volunteer Rohan', role: 'volunteer', zoneId: 'Z3' },
      { id: 'V3', name: 'Volunteer Priya', role: 'volunteer', zoneId: 'Z4' },
      { id: 'S1', name: 'Supervisor North', role: 'supervisor', zoneId: 'Z2' },
      { id: 'S2', name: 'Supervisor South', role: 'supervisor', zoneId: 'Z4' },
    ].map((r) => ({ ...r, status: 'available', incidentId: null })),
    incidents: [],
    nextId: 1,
  };
}

// Short standard operating procedures shown to the responder with each alert.
export const SOP = {
  medical: ['Check responsiveness and breathing', 'Clear space and keep the crowd back', 'Call 108 if unconscious or not breathing', 'Update status when on scene'],
  fire: ['Raise the alarm and start evacuating the zone', 'Use an extinguisher only if it is safe', 'Call fire services (101) if it is spreading', 'Keep exits clear'],
  crowd: ['Stop entry to the zone at its gates', 'Open the overflow route', 'Use the PA to redirect people calmly', 'Watch for falls and pushing'],
  security: ['Do not confront alone; wait for backup', 'Keep bystanders away', 'Note descriptions and direction', 'Call police (112) if anyone is at risk'],
  lost: ['Get a description and last place seen', 'Alert volunteers in nearby zones', 'Bring the person to the help desk', 'Confirm identity before handing over'],
  facilities: ['Check the issue on site', 'Call housekeeping or maintenance', 'Cordon off if unsafe'],
  other: ['Assess the situation', 'Escalate to your supervisor if unsure'],
};
