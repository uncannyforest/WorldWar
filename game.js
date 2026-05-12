const SQRT3 = Math.pow(3, .5);
const SCALE = 10;
const canvas = document.querySelector('#game').getContext('2d');
const button = document.querySelector('button');
let CENTER;
let MAX_X;
let MAX_Y_0;
const MIN_Y = (x) => -MAX_Y_0 - Math.floor(x / 2)
const MAX_Y = (x) => MAX_Y_0 - Math.ceil(x / 2)
const inBounds = ({x, y}) => x >= -MAX_X && x <= MAX_X && y >= MIN_Y(x) && y <= MAX_Y(x);
let grid;
let TRANSPARENT = { r: 0, g: 0, b: 0, a: 0 };
const countries = [];
const sea = [];
const boatsCreated = [];
let RAD = 3;
const NUM_PLAYERS = 16;
const COLOR_VARIATION = .5;
const NUM_HUMANS = 1;
const NUM_COUNTRIES = 64;
const COUNTRY_SIZE = 29*3;
let players = [];
let neutralWorld = false;
let drawWorld = false;
let worldBlueprint = null;
const users = new Array(NUM_PLAYERS).fill().map((_, i) => i).filter(i => i >= NUM_PLAYERS - NUM_HUMANS);
let sel;
let action = 'start';
const attTime = 100;
const botTime = 20;
const skipAnimate = false;
let currentPlayer = -1;
const reduceLuck = 2;

wait = function(ms) {
  return new Promise(resolve => {
    const intId = setInterval(() => {
      clearInterval(intId);
      resolve();
    }, ms)
  })
}

ImageData.prototype.setPixel = function({x, y}, r, g, b, a = 255) {
  const rPos = this.width * y * 4 + x * 4;
  if (typeof r == 'object') {
    g = r.g;
    b = r.b;
    a = r.a ?? 255;
    r = r.r;
  }
  this.data[rPos] = r;
  this.data[rPos + 1] = g;
  this.data[rPos + 2] = b;
  this.data[rPos + 3] = a;
};
ImageData.prototype.getPixel = function({x, y}) {
  const rPos = this.width * y * 4 + x * 4;
  return { r: this.data[rPos], g: this.data[rPos + 1], b: this.data[rPos + 2], a: this.data[rPos + 3] };
};
CanvasRenderingContext2D.prototype.drawCircle = function ({x, y}, radius, width, fill, outline) {
  this.moveTo(x, y);
  this.beginPath();
  this.arc(x, y, radius, 0, 2 * Math.PI, false);
  this.fillStyle = `rgb(${fill.r} ${fill.g} ${fill.b})`;
  this.fill();
  this.lineWidth = width;
  this.strokeStyle = `rgb(${outline.r} ${outline.g} ${outline.b})`;;
  this.stroke();
}

const draw = function(callback) {
  const image = canvas.getImageData(0, 0, canvas.canvas.width, canvas.canvas.height);
  callback(image);
  canvas.putImageData(image, 0, 0);
}

class Pixel {
  constructor(x, y) {
    this.x = Math.round(x);
    this.y = Math.round(y);
  }
  plus(pixel) {
    return new Pixel(this.x + pixel.x, this.y + pixel.y);
  }
  minus(pixel) {
    return new Pixel(this.x - pixel.x, this.y - pixel.y);
  }
}

class Color {
  constructor(r, g, b) {
    this.r = r;
    this.g = g;
    this.b = b;
  }
  blend({r, g, b}, amount) {
    return new Color(r * amount + this.r * (1 - amount),
      g * amount + this.g * (1 - amount),
      b * amount + this.b * (1 - amount));
  }
}
Color.random = () => new Color(Random.range(0, 256), Random.range(0, 256), Random.range(0, 256));
Color.basic = [new Color(255, 0, 64), new Color(255, 128, 0), new Color(128, 192, 0), new Color(0, 192, 128),
  new Color(0, 64, 255),  new Color(192, 0, 255), new Color(255, 192, 255), new Color(64, 64, 64)];

class HexPos {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.z = -x - y;
    }
    get world() { return new Pixel(this.x * SCALE, (-this.x - this.y * 2) / SQRT3 * SCALE).plus(CENTER); }
    add(other) {
      return new HexPos(this.x + other.x, this.y + other.y)
    }
    multiply(factor) {
      return new HexPos(this.x * factor, this.y * factor);
    }
    get adj() {
      return HexPos.units.map(p => this.add(p));
    }
    get armyDist() {
      return [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1],
          [2, -1], [2, 0], [1, 1], [0, 2], [-1, 2], [-2, 2],
          [-2, 1], [-2, 0], [-1, -1], [0, -2], [1, -2], [2, -2]]
        .map(([x, y]) => new HexPos(this.x + x, this.y + y));
    }
    get randomAdj() {
      return Random.inArray(this.adj);
    }
    equals(p) {
      return this.x === p.x && this.y === p.y
    }
    isIn(list) {
      return list.find(i => this.equals(i)) != undefined;
    }
}
HexPos.fromWorld = (pixel, pixelY) => {
  if (typeof pixel === 'number') {
    pixel = new Pixel(pixel, pixelY);
  }
  const coord = pixel.minus(CENTER);
  const fX = coord.x / SCALE;
  const fY = (-coord.y * SQRT3 / 2 - coord.x / 2) / SCALE;
  const fZ = -fX - fY;
  let x = Math.round(fX);
  let y = Math.round(fY);
  let z = Math.round(fZ);
  if (x + y + z != 0) {
    if (Math.abs(fX - x) > Math.abs(fY - y) && Math.abs(fX - x) > Math.abs(fZ - z))
      x = -y - z;
    else if (Math.abs(fY - y) > Math.abs(fZ - z))
      y = -x - z;
    else
      z = -x - y; // not used, but here for clarity
  }
  return new HexPos(x, y);
};
HexPos.units = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
  .map(([x, y]) => new HexPos(x, y));
// list all positions with a given magnitude
HexPos.listAllWithMagnitude = (mag) => {
  if (mag === 0) return [new HexPos(0, 0)];
  const result = [];
  for (let i = 0; i < 6; i++) {
      let corner = HexPos.units[i].multiply(mag);
      const increment = HexPos.units[(i + 2) % 6];
      result.push(corner);
      for (let j = 1; j < mag; j++) {
          corner = corner.add(increment);
          result.push(corner);
      }
  }
  return result;
}

class Grid {
  constructor() {
    this.grid = [];
  }
  get({x, y}) {
    return this.grid[x]?.[y];
  }
  set({x, y}, value) {
    if (!this.grid[x]) this.grid[x] = [];
    this.grid[x][y] = value;
  }
}
// return Country or Boat object with given id
Grid.fromId = (id) => id >= 0 ? countries[id] : Boat.fromId(id)
// this must be computed after every move so .adj values are ready for render function to access
Grid.updateAdj = () => {
  for (const boat of Boat.all()) boat.updateAdj();
  for (const country of countries) country.updateAdj();
}

// List of currently selected items
// this.list[0] is the primary selected item
class Selected {
  constructor() {
    this.list = [];
  }
  // whether list is non-empty
  get any() {
    return this.list.length > 0;
  }
  // whether primary item is a boat
  get isBoat() {
    return this.any && this.list[0] < 0;
  }
  // primary selected item: returns Country or Boat object
  get main() {
    return this.any ? Grid.fromId(this.list[0]) : null
  }
  // primary selected item - if it's a country
  get country() {
    return this.any && this.list[0] >= 0 ? countries[this.list[0]] : null;
  }
  // primary selected item - if it's a boat
  get boat() {
    return this.any && this.list[0] < 0 ? Boat.fromId(this.list[0]) : null;
  }
}
sel = new Selected();

class Country {
  constructor(id, center) {
    this.id = id;
    this.center = center;
    this.innerPos = [];
    this.edgePos = [];
    this.adjCountries = []; // returns ids for countries only
    this.player = null;
    this.armies = 1;
    this.adjSea = []; // sea accessible to click, ever
    this.adjEmptySea = []; // sea accessible to click currently (no boat present)
    this.adj = []; // ids for all adjacent boats and countries
  }
  // function on Countries and Boats to determine type
  get isBoat() {
    return false;
  }
  // how many armies are available to attack - 1 stays behind
  get attArmies() {
    return this.armies - 1;
  }
  // this must be recomputed each step, ready for the render function to access
  updateAdj() {
    this.adj = Boat.all().filter(boat => boat.center.isIn(this.adjSea))
      .map(boat => boat.id)
      .concat(this.adjCountries);
  }
  // call after victory to decrease by # of troops that have moved
  celebrate(decrease) {
    this.armies -= decrease;
    Grid.updateAdj();
  }
}

class Boat {
  constructor(idx, player, armies) {
    this.id = -1 - idx; // all ids are negative to avoid collision with countries
    this.player = player;
    this.armies = armies;
    this.center = null;
    this.movedYet = true; // allow move once per turn
    this.adjSea = []; // sea accessible to click, ever
    this.adjEmptySea = [];// sea accessible to click currently (no boat present)
    this.adj = []; // ids for all adjacent boats and countries
  }
  // function on Countries and Boats to determine type
  get isBoat() {
    return true;
  }
  // boats are deactivated by removing them from the board
  // this is how to confirm they're still on the board
  get inUse() {
    return this.center != null;
  }
  // move boat & update rendering & adjSea
  moveTo(newCenter) {
    if (this.center != null)
      for (const o of HexPos.units.concat(new HexPos(0, 0)))
        grid.set(this.center.add(o), undefined);
    this.center = newCenter;
    if (this.center != null) {
      for (const o of HexPos.units.concat(new HexPos(0, 0)))
        grid.set(this.center.add(o), this.id);
      this.adjSea = HexPos.listAllWithMagnitude(3)
        .concat(HexPos.listAllWithMagnitude(4))
        .concat(HexPos.listAllWithMagnitude(5))
        .concat(HexPos.listAllWithMagnitude(6))
        .map(offset => this.center.add(offset))
        .filter(p => p.isIn(sea));
    } else {
      this.adjSea = [];
    }
    this.movedYet = true;
    Boat.updateTooCloseToOtherBoats();
    Grid.updateAdj();
  }
  // for boats, all armies are available to attack
  get attArmies() {
    return this.armies;
  }
  // call after victory to deactivate a boat & remove from board (inUse() will return false)
  celebrate() {
    this.moveTo(null);
  }
  // this must be recomputed each step, ready for the render function to access
  updateAdj() {
    this.adj = this.center ? Boat.adjArmiesToSea(this.center).map(c => c.id) : []
  }
}
// list of normally-valid ocean positions that a new boat may not occupy currently
Boat.tooCloseToOtherBoats = [];
// always use instead of boatsCreated to exclude decomissioned boats
Boat.all = () => boatsCreated.filter(b => b.inUse)
// all Country and Boat objects adjacent to the given location
Boat.adjArmiesToSea = (center) => {
  return countries.concat(Boat.all())
    .filter(c => center.isIn(c.adjSea))
}
// return Boat object for given 0-indexed number
// warning: allows returning decommissioned boats
Boat.fromId = (id) => {
  const idx = -1 - id;
  return boatsCreated[idx];
}
// set all Boats to movedYet = false
Boat.resetMoves = () => {
  for (const boat of Boat.all()) {
    boat.movedYet = false;
  }
}
// update all arrays depending on current boat positions
Boat.updateTooCloseToOtherBoats = () => {
  Boat.tooCloseToOtherBoats = [];
  for (const boat of Boat.all())
    for (const offset of HexPos.listAllWithMagnitude(2).concat(HexPos.listAllWithMagnitude(1)).concat(new HexPos(0, 0)))
      Boat.tooCloseToOtherBoats.push(boat.center.add(offset));
  for (const boat of Boat.all())
    boat.adjEmptySea =
      boat.adjSea.filter(p => grid.get(p) === undefined && !p.isIn(Boat.tooCloseToOtherBoats));
  for (const country of countries)
    country.adjEmptySea =
      country.adjSea.filter(p => grid.get(p) === undefined && !p.isIn(Boat.tooCloseToOtherBoats));
}

// Roll dice for this country — uses player dice
// If country is neutral, uses attacking player's dice with flag invertLuck
// Returns dice array in descending order of value
Country.prototype.rollDice = Boat.prototype.rollDice = function(attackingCountry, max = 19) {
  const attacking = attackingCountry === this;
  let player = this.player ?? attackingCountry.player;
  let invertLuck = this.player === null;
  return new Array(Math.min(max, attacking ? this.attArmies : this.armies)).fill().map(() => players[player].rollDie(invertLuck)).sort().reverse();
}
// Returns all adjacent Countries and Boats that are enemy-controlled
Country.prototype.adjEnemies = Boat.prototype.adjEnemies = function() {
  return this.adj.filter(c => Grid.fromId(c).player !== this.player);
}

class Player {
  constructor(color) {
    this.color = color;
    this.diceCards = [0, 1, 1, 1, 1, 1, 1]; // no dice card has value 0 but we use a 0-indexed array anyway for simplicity
  }
  // all countries controlled by player
  get countries() {
    return countries.filter(c => players[c.player] === this).map(c => c.id);
  }
  // all boats controlled by player
  get boats() {
    return Boat.all().filter(b => players[b.player] === this).map(c => c.id);
  }
  // all boats and countries controlled by player
  get possToSel() {
    return Boat.all().filter(b => players[b.player] === this).map(b => b.id).concat(this.countries);
  }
  // number of armies accrued each turn
  get fortification() {
    return this.countries.length;
  }
  // Returns a number between 1 and 6.
  // If reduceLuck === 1, rather than using a traditional die model, we use a deck of cards with values 1 to 6.
  // Every time the deck is empty, we reshuffle.  The deck model smooths out variations in luck to make things fairer.
  // invertLuck is used when a card is drawn for an attacked neutral country.  The returned value is 7 minus the card's value.
  rollDie(invertLuck) {
    if (reduceLuck === 0) return Random.range(1, 7);
    const totalCards = this.diceCards.reduce((acc, cur) => acc + cur);
    const cardId = Random.range(0, totalCards);
    let cardsCounted = 0;
    let cardSelected = 0;
    for (let i = 1; i <= 6; i++) {
      cardsCounted += this.diceCards[i];
      if (cardId < cardsCounted) {
        cardSelected = i;
        break;
      }
    }
    this.diceCards[cardSelected]--;
    if (reduceLuck === 1 && this.diceCards[cardSelected] === 0)
      for (let i = 1; i <= 6; i++)
        this.diceCards[i]++
    if (reduceLuck === 2 && totalCards === 1) // before drawing a card
      this.diceCards = [0, 1, 1, 1, 1, 1, 1]
    return invertLuck ? 7 - cardSelected : cardSelected;
  }
}

const Random = {
  range: (min, max) => Math.floor(Math.random() * (max - min)) + min,
  inArray: (arr) => arr[Random.range(0, arr.length)]
};

// map setup: first step
const load = async function() {
  document.querySelector('#fileInput').hidden = true;
  action = 'wait';
  button.disabled = true;
  canvas.canvas.width  = window.innerWidth;
  canvas.canvas.height = window.innerHeight;
  CENTER = new Pixel(canvas.canvas.width / 2, canvas.canvas.height / 2);
  MAX_X = HexPos.fromWorld(canvas.canvas.width, 0).x - 1, 0;
  MAX_Y_0 = HexPos.fromWorld(canvas.canvas.width / 2, 0).y - 1;
  grid = new Grid();
  players = new Array(NUM_PLAYERS).fill()
    .map((_, i) => new Player(Color.basic[i % Color.basic.length].blend(Color.random(), .5)));
  console.log('seed countries', new Date());
  if (drawWorld) {
    action = 'draw';
  } else for (let i = 0; i < NUM_COUNTRIES; ) {
    const xCenter = Random.range(-MAX_X + RAD, MAX_X + 1 - RAD);
    const center = new HexPos(xCenter, Random.range(MIN_Y(xCenter) + RAD, MAX_Y(xCenter) + 1 - RAD));
    if (tryCountryLocation(center)) i++;
  }
}

// map setup: try to create a Country at given location, returns true if successful
const tryCountryLocation = (center) => {
  let invalidLoc = false;
  if (worldBlueprint) {
    const pixel = worldBlueprint.getPixel(center.world);
    if (!pixel.a || pixel.a < 16) return false;
  }
  for (let x = center.x - RAD; x <= center.x + RAD; x++) {
    for (let y = center.y - RAD; y <= center.y + RAD; y++) {
      const p = new HexPos(x, y);
      if (p.z >= center.z - RAD && p.z <= center.z + RAD) {
        if (grid.get(p) !== undefined) invalidLoc = true;
      }
    }
  }
  if (invalidLoc) return false;
  const c = new Country(countries.length, center);
  if (neutralWorld) {
    if (countries.length < NUM_PLAYERS) c.player = countries.length;
  } else {
    c.player = countries.length % NUM_PLAYERS;
  }
  if (c.player !== null) c.armies = 2;
  countries.push(c);
  for (let x = center.x - RAD; x <= center.x + RAD; x++) {
    for (let y = center.y - RAD; y <= center.y + RAD; y++) {
      const p = new HexPos(x, y);
      if (p.z >= center.z - RAD && p.z <= center.z + RAD) {
        grid.set(p, countries.length - 1);
      }
    }
  }
  if (drawWorld) {
    redrawMap();
  }
  if (countries.length === NUM_COUNTRIES) {
    action = 'wait';
    finishLoading();
  }
  return true;
}

// map setup: having set Country locations, finalize map
const finishLoading = async function () {
  console.log('expand countries', new Date());
  for (let i = 0; i < COUNTRY_SIZE; i++) {
    for (let c = 0; c < countries.length; c++) {
      let p = countries[c].center;
      while (true) {
        p = p.randomAdj;
        if (!inBounds(p)) break;
        if (worldBlueprint) {
          const pixel = worldBlueprint.getPixel(p.world);
          if (!pixel.a || pixel.a < 16) break;
        }
        const gridVal = grid.get(p);
        if (gridVal === undefined) {
          grid.set(p, c);
          break;
        } else if (gridVal !== c) {
          break;
        }
      }
    }
  }
  console.log('organize countries', new Date());
  for (let x = -MAX_X; x <= MAX_X; x++) {
    for (let y = MIN_Y(x); y <= MAX_Y(x); y++) {
      const p = new HexPos(x, y);
      const c = grid.get(p);
      if (c === undefined) continue; // wait on sea until next step
      const country = countries[c];
      let isEdge = false;
      for (const adj of p.adj) {
        if (grid.get(adj) !== c) {
          isEdge = true;
          if (grid.get(adj) !== undefined && !country.adjCountries.includes(grid.get(adj)))
            country.adjCountries.push(grid.get(adj));
        }
      }
      if (isEdge) country.edgePos.push(p);
      else country.innerPos.push(p);
    }
  }
  console.log('manage sea', new Date());
  const withinLandReach = HexPos.listAllWithMagnitude(2)
    .concat(HexPos.listAllWithMagnitude(3));
  for (let x = -MAX_X; x <= MAX_X; x++) {
    cell: for (let y = MIN_Y(x); y <= MAX_Y(x); y++) {
      const p = new HexPos(x, y);
      if (grid.get(p) !== undefined) continue; // countries were last step
      for (const adj of p.adj)
        if (grid.get(adj) !== undefined) continue cell; // prohibit touching land
      sea.push(p);
      for (const offset of withinLandReach) {
        const adjCountry = countries[grid.get(p.add(offset))];
        if (adjCountry === undefined) continue;
        if (!p.isIn(adjCountry.adjSea))
          adjCountry.adjSea.push(p);
          adjCountry.adjEmptySea.push(p);
      }
    }
  }
  redrawMap();
  if (skipAnimate) await wait(attTime);
  animate();
}

// Attack country: parameter defNum refers to Country/Boat id
// Uses state property `sel.main` to determine attacking entity
const attack = async function(defNum) {
  const att = sel.main;
  sel.list.push(defNum);
  if (!skipAnimate) redrawMap();
  if (!skipAnimate) await wait(attTime);
  const def = Grid.fromId(defNum);
  const attDice = att.rollDice(att, def.isBoat ? 7 : 18);
  const defDice = def.rollDice(att);
  for (let i = 0; i < Math.min(attDice.length, defDice.length); i++) {
    if (attDice[i] >= defDice[i]) def.armies--;
    else att.armies--;
  }
  if (def.armies < 1) {
    def.player = att.player;
    def.armies = Math.min(def.isBoat ? 7 : 18, att.attArmies);
    att.celebrate(def.armies);
  }
  if (att.armies < 1) { // only possible when we were a boat
    att.moveTo(null);
  }
}

// creates new Boat at position
// Uses state property `sel.main` to determine source of armies
const launchBoat = function(position) {
  let armies = Math.min(7, sel.main.armies - 1);
  const boat = new Boat(boatsCreated.length, currentPlayer, armies);
  sel.main.armies -= armies;
  boatsCreated.push(boat)
  boat.moveTo(position);
}

// End turn - fortify and allow Boats to move next turn
// Uses state array `sel.list` to determine countryIds (unless passed as second parameter)
// Places one army in order on each selected country, in a loop, until all are placed
const fortify = function(player, countryIds = sel.list) {
  for (let i = 0; i < players[player].fortification; i++) {
    countryIds = countryIds.filter(id => countries[id].armies < 19);
    if (countryIds.length == 0) return;
    countries[countryIds[i % countryIds.length]].armies++;
  }
  Boat.resetMoves();
}

// render function
const redrawMap = function() {
  console.log('draw background', new Date());
  draw((image) => {
    console.log('sel.list', sel.list);
    // Render each pixel left to right, top to bottom
    for (let x = 0; x < canvas.canvas.width; x++) {
      for (let y = 0; y < canvas.canvas.height; y++) {
        const p = HexPos.fromWorld(x, y);
        const c = grid.get(p);
        if (c !== undefined && c >= 0) { // country
          const country = countries[c];
          let color;
          if (country.player !== null)
            color = players[country.player].color;
          else color = new Color(42, 42, 42);
          const onEdge = country.edgePos.filter(p.equals.bind(p)).length > 0;
          const selected = sel.list.includes(c);
          const canSelect = action === 'att' && sel.any && sel.main.adj.includes(c)
              && country.player !== currentPlayer;
          if (onEdge && (country.player !== null || (canSelect && !selected))) {
            image.setPixel({x, y}, color.blend(
                selected || canSelect ? new Color(128, 128, 128) :
                new Color(0, 0, 0),
                COLOR_VARIATION));
          } else {
            image.setPixel({x, y},
                selected ? color.blend(new Color(255, 255, 255), COLOR_VARIATION) :
                color);
          }
        } else if (c !== undefined) { // boat
          const player = players[Boat.fromId(c).player];
          const color = player.color;
          const selected = sel.list.includes(c);
          image.setPixel({x, y}, selected ? color : color.blend(
              new Color(0, 0, 0),
              COLOR_VARIATION));
        } else { // water
          if (action === 'att' && sel.any && p.isIn(sel.main.adjEmptySea))
            image.setPixel({x, y}, new Color(64, 64, 64));
          else image.setPixel({x, y}, new Color(0, 0, 0));
        }
      }
    }
  });
  // Now add armies
  console.log('draw armies', new Date());
  for (const country of countries) {
    if (country.player != null) {
      for (let i = 0; i < country.armies; i++) {
        canvas.drawCircle(country.center.armyDist[i].world, SCALE / 2 - 2, 2, new Color(255, 255, 255),
          players[country.player].color.blend(new Color(255, 255, 255), .5))
      }
    }
  }
  for (const boat of Boat.all()) {
    for (let i = 0; i < boat.armies; i++) {
      canvas.drawCircle(boat.center.armyDist[i].world, SCALE / 2 - 2, 2, new Color(255, 255, 255),
        players[boat.player].color.blend(new Color(255, 255, 255), .5))
    }
  }
}

// Handle canvas click by player
canvas.canvas.addEventListener('click', async ({x, y}) => {
  const p = HexPos.fromWorld(x, y);
  const c = grid.get(p);
  if (action === 'att') {
    if (c !== undefined) {
      const target = Grid.fromId(c);
      if (target.player === currentPlayer && (!target.isBoat || !target.movedYet)) {
        sel.list = [c];
        redrawMap();
      } else if (sel.any && sel.main.adj.includes(c)) {
        await attack(c);
        sel.list = [];
        redrawMap();
      } else console.log('invalid att click on country or boat');
    } else if (p.isIn(sea) && !p.isIn(Boat.tooCloseToOtherBoats)) {
      if (sel.any && p.isIn(sel.main.adjEmptySea)) {
        if (sel.isBoat) {
          sel.boat.moveTo(p);
        } else {
          launchBoat(p);
        }
        sel.list = []
        redrawMap();
      } else console.log ('invalid att click on sea')
    } else console.log('invalid att click on coast');
  } else if (action === 'fort') {
    if (c !== undefined && c >= 0) {
      if (c >= 0 && countries[c].player === currentPlayer) {
        if (sel.list.includes(c)) sel.list.splice(sel.list.indexOf(c), 1)
        else sel.list.push(c);
        redrawMap();
        button.disabled = !sel.any;
      } else console.log('invalid fort click on country');
    } else console.log('invalid fort click outside country');
  } else if (action === 'draw') {
    tryCountryLocation(p);
  }
})

button.addEventListener('click', (e) => {
  if (action === 'fort' || (action === 'att' && players[currentPlayer].countries.length === 0)) {
    action = 'wait'
    fortify(currentPlayer);
    sel.list = [];
    redrawMap();
    button.disabled = true;
    button.innerText = 'End turn'
    animate();
  } else if (action === 'att') {
    action = 'fort'
    redrawMap();
    button.innerText = 'Fortify selected countries'
    if (!sel.any) button.disabled = true;
  } else if (action === 'start') {
    load();
  }
})

// Methods used by computer player AI

// used to filter which countries to consider attacking
// armiesToCompare: attacking armies available
// theirId: defending entity id
const safeToAttack = (armiesToCompare) => (theirId) => {
  const theirs = Grid.fromId(theirId);
  // equal population size favors the attacker only for armies of at least 5.
  return armiesToCompare >= theirs.armies || armiesToCompare === theirs.armies - 1 && armiesToCompare >= 4;
}

const shouldAIAdvancePlanBoatAttack = (from, bonusArmies = 0) => (target) => {
  console.log("Considering advance attack", from, target);
  return !target.isBoat && target.player !== currentPlayer && safeToAttack(from.attArmies + bonusArmies)(target.id);
};

const shouldAILaunchBoat = () => {
  if (sel.main.adjEnemies().some(safeToAttack(sel.main.attArmies + 2)))
    return null;
  const adjSea = Random.inArray(sel.main.adjEmptySea);
  if (adjSea == null) return null;
  if (sel.main.adjEnemies().length > 0)
    return adjSea;
  if (Boat.adjArmiesToSea(adjSea).some(shouldAIAdvancePlanBoatAttack(sel.main)))
    return adjSea;
  return null;
}

// main game loop (when not waiting for player input)
const animate = async function () {
  currentPlayer = (currentPlayer + 1) % players.length;
  while (!users.includes(currentPlayer)) {
    if (players[currentPlayer].countries.length + players[currentPlayer].countries.length === 0) {
      currentPlayer = (currentPlayer + 1) % players.length; continue;
    }
    if (!skipAnimate) await wait(botTime);
    for (let t = 0; t < 200; t++) {
      const possToSel = players[currentPlayer].possToSel.filter(id => {
        const item = Grid.fromId(id);
        return item.isBoat ? !item.movedYet : item.attArmies > 0;
      });
      if (possToSel.length === 0) break;
      sel.list = [Random.inArray(possToSel)];
      const adj = sel.main.adjEnemies().filter(safeToAttack(sel.main.attArmies));
      if (adj.length > 0) {
        const target = Random.inArray(adj);
        if (!skipAnimate) redrawMap();
        if (!skipAnimate) await wait(botTime);
        await attack(target);
        sel.list = [];
        if (!skipAnimate) redrawMap();
        if (!skipAnimate) await wait(botTime);
      } else {
        const launchHere = shouldAILaunchBoat();
        if (launchHere) {
          if (!skipAnimate) redrawMap();
          if (!skipAnimate) await wait(botTime);
          if (sel.main.isBoat) sel.main.moveTo(launchHere);
          else launchBoat(launchHere);
          if (!skipAnimate) redrawMap();
          if (!skipAnimate) await wait(botTime);
        }
      }
    }
    sel.list = [];
    if (players[currentPlayer].countries.length === 0) {
      currentPlayer = (currentPlayer + 1) % players.length; continue;
    }
    let toFortify = players[currentPlayer].countries.filter(c => countries[c].adjEnemies().length > 0);
    if (toFortify.length === 0) {
      console.log('Looking for strategic army placement', currentPlayer, players[currentPlayer].countries);
      for (const c of players[currentPlayer].countries) {
        const adjSea = Random.inArray(countries[c].adjEmptySea);
        if (!adjSea) break;
        if (Boat.adjArmiesToSea(adjSea).some(shouldAIAdvancePlanBoatAttack(countries[c], players[currentPlayer].countries.length))) {
          toFortify = [c];
          break;
        }
      }
    }
    if (toFortify.length === 0) toFortify = players[currentPlayer].countries;
    console.log('toFortify', toFortify);
    fortify(currentPlayer, toFortify);
    if (!skipAnimate) redrawMap();
    currentPlayer = (currentPlayer + 1) % players.length;
  }
  if (skipAnimate) redrawMap();
  action = 'att';
  button.disabled = false;
}

async function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}

async function loadMapFromFile() {
  const input = document.querySelector('#fileInput');
  console.log(input.files)

  const base64 = await toBase64(input.files[0]);
  console.log(base64)

  const img = new Image();
  img.onload = function () {
      console.log(this)
      const ctx = document.querySelector('#imageToLoad').getContext("2d");
      ctx.canvas.width  = window.innerWidth;
      ctx.canvas.height = window.innerHeight;
      ctx.drawImage(img, 0, 0);
      worldBlueprint = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
      load();
  }
  img.src = base64;
}
