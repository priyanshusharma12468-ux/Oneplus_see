// EfficientDet Lite0's COCO labels. Descriptions stay local and class-level.
const groups = {
  People: 'person',
  Transport: 'bicycle|car|motorcycle|airplane|bus|train|truck|boat',
  Street: 'traffic light|fire hydrant|stop sign|parking meter|bench',
  Animal: 'bird|cat|dog|horse|sheep|cow|elephant|bear|zebra|giraffe',
  Accessory: 'backpack|umbrella|handbag|tie|suitcase',
  Sport: 'frisbee|skis|snowboard|sports ball|kite|baseball bat|baseball glove|skateboard|surfboard|tennis racket',
  Tableware: 'bottle|wine glass|cup|fork|knife|spoon|bowl',
  Food: 'banana|apple|sandwich|orange|broccoli|carrot|hot dog|pizza|donut|cake',
  Home: 'chair|couch|potted plant|bed|dining table|toilet|sink|clock|vase',
  Electronics: 'tv|laptop|mouse|remote|keyboard|cell phone',
  Appliance: 'microwave|oven|toaster|refrigerator|hair drier',
  Everyday: 'book|scissors|teddy bear|toothbrush',
};
const categories = new Map(Object.entries(groups).flatMap(([category, labels]) =>
  labels.split('|').map(label => [label, category])
));
const descriptions = {
  person: 'A person in view', bicycle: 'Pedal-powered cycle', car: 'Passenger vehicle',
  motorcycle: 'Motorized two-wheeler', airplane: 'Fixed-wing aircraft', bus: 'Passenger transport',
  train: 'Rail transport', truck: 'Cargo vehicle', boat: 'Watercraft',
  'traffic light': 'Road signal', 'fire hydrant': 'Water supply point', 'stop sign': 'Road sign',
  'parking meter': 'Parking payment device', bench: 'Shared seating',
  bird: 'Feathered animal', cat: 'Small feline', dog: 'Domestic canine', horse: 'Hoofed mammal',
  sheep: 'Woolly grazer', cow: 'Domestic bovine', elephant: 'Large mammal with a trunk',
  bear: 'Large land mammal', zebra: 'Striped equine', giraffe: 'Long-necked grazer',
  backpack: 'Shoulder-strap bag', umbrella: 'Portable canopy', handbag: 'Personal carry bag',
  tie: 'Formal neckwear', suitcase: 'Travel luggage', frisbee: 'Flying disc', skis: 'Snow equipment',
  snowboard: 'Board for riding snow', 'sports ball': 'Ball for play', kite: 'Wind-powered flier',
  'baseball bat': 'Bat for hitting a ball', 'baseball glove': 'Catching mitt',
  skateboard: 'Wheeled board', surfboard: 'Board for riding waves', 'tennis racket': 'Stringed racket',
  bottle: 'Narrow-neck container', 'wine glass': 'Stemmed drinkware', cup: 'Drinking vessel',
  fork: 'Pronged utensil', knife: 'Cutlery', spoon: 'Scooping utensil', bowl: 'Deep serving dish',
  banana: 'Soft tropical fruit', apple: 'Fleshy orchard fruit', sandwich: 'Bread with filling',
  orange: 'Citrus fruit', broccoli: 'Green flowering vegetable', carrot: 'Root vegetable',
  'hot dog': 'Sausage in a bun', pizza: 'Flatbread with toppings', donut: 'Sweet pastry',
  cake: 'Baked dessert', chair: 'Single seat', couch: 'Upholstered seating',
  'potted plant': 'Plant in a container', bed: 'Sleeping furniture', 'dining table': 'Table for meals',
  toilet: 'Bathroom fixture', sink: 'Washing basin', clock: 'Time display', vase: 'Flower container',
  tv: 'Video display', laptop: 'Portable computer', mouse: 'Pointing device', remote: 'Handheld controller',
  keyboard: 'Typing device', 'cell phone': 'Mobile handset', microwave: 'Compact cooking appliance',
  oven: 'Enclosed cooking appliance', toaster: 'Bread browning appliance', refrigerator: 'Cold storage',
  'hair drier': 'Air styling tool', book: 'Bound pages', scissors: 'Cutting tool',
  'teddy bear': 'Plush toy', toothbrush: 'Dental care tool',
};

export function pickObject(detections, width, height) {
  let best = null;
  for (const { boundingBox: box, categories: [result] } of detections) {
    const label = result?.categoryName;
    if (!box || !categories.has(label)) continue;
    const x = (box.originX + box.width / 2) / width;
    const y = (box.originY + box.height / 2) / height;
    const area = box.width * box.height / (width * height);
    const rank = result.score + 0.25 * Math.sqrt(area) - 0.8 * Math.hypot(x - 0.5, y - 0.5);
    if (best && best.rank >= rank) continue;
    best = {
      label, rank, x, y, box, leftEdge: box.originX / width, topEdge: box.originY / height,
      rightEdge: (box.originX + box.width) / width, bottom: (box.originY + box.height) / height,
      name: label === 'tv' ? 'TV' : label[0].toUpperCase() + label.slice(1),
      category: categories.get(label), description: descriptions[label],
      confidence: Math.round(result.score * 100),
    };
  }
  return best;
}

// Reserve the right edge for zoom and allow space for the expanded card.
export function positionCard(object, frame, stage) {
  // The visible video has already been cropped for zoom in the detector canvas.
  const dx = frame.left - stage.left;
  const dy = frame.top - stage.top;
  const width = Math.min(220, stage.width - 56);
  const x = dx + object.x * frame.width;
  const bottom = dy + object.bottom * frame.height;
  const bounds = object.box && {
    left: dx + Math.max(4, object.leftEdge * frame.width - 8),
    top: dy + Math.max(4, object.topEdge * frame.height - 8),
    right: stage.width - dx - Math.min(frame.width - 4, object.rightEdge * frame.width + 8),
    bottom: stage.height - dy - Math.min(frame.height - 4, object.bottom * frame.height + 8),
  };
  const below = bottom + 16;
  const y = below + 112 > stage.height && bounds?.top >= 120 ? bounds.top - 120 : below;
  return {
    bounds,
    left: Math.max(0, Math.min(stage.width - width - 52, x - width / 2)),
    top: Math.max(0, Math.min(stage.height - 112, y)),
  };
}

// Require two consistent samples before switching. Brief misses should not flash the card.
export function createTracker() {
  let candidate, hits = 0, misses = 0, previous = null;
  return (next) => {
    hits = next && candidate === next.label ? hits + 1 : next ? 1 : 0;
    candidate = next?.label;
    if (hits >= 2) {
      misses = 0;
      if (previous?.label === next.label) {
        next.left += (previous.left - next.left) * 0.4;
        next.top += (previous.top - next.top) * 0.4;
      }
      previous = next;
    } else if (++misses >= 2) {
      previous = null;
    }
    return previous;
  };
}
