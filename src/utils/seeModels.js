// General teaching models. Nothing here is an inferred teardown of a specific device.
function model(name, flow, past, now, rows) {
  const parts = rows.map(([name, purpose, material, connection, engineering, build, failure]) =>
    ({ name, purpose, material, connection, engineering, build, failure }));
  return { name, flow, past, now, parts };
}

export const models = {
  camera: model('Camera', 'The lens focuses light onto a sensor. The sensor measures the light, and the processor turns those measurements into a photo.',
    'Film cameras recorded light on a chemical emulsion.', 'Digital cameras sample light with an electronic sensor.', [
      ['Image sensor', 'Measures the light at millions of tiny points. Each point helps form the picture.', 'Silicon and colour filters', 'The lens focuses an image onto its surface.', 'Photodiodes accumulate charge during exposure. Readout circuits digitize each pixel.', 'Mount the sensor on the circuit board.', 'Images may show dead pixels or disappear entirely.'],
      ['Processor', 'Builds a photograph from the sensor readings.', 'Silicon and copper', 'It uses the sensor’s measurements to work out colours, then saves the photo.', 'Demosaicing estimates missing colour channels from adjacent filtered pixels.', 'Attach and connect the image processor.', 'The camera may stop saving usable images.'],
      ['Aperture', 'Controls how much light enters the camera, like the pupil of your eye.', 'Coated metal blades', 'A wider opening lets more light reach the sensor.', 'The f-number is focal length divided by entrance pupil diameter.', 'Fit overlapping blades into the iris ring.', 'Photos may come out too dark or too bright.'],
      ['Lens group', 'Bends light to form a focused image.', 'Coated optical glass', 'Directs light through the aperture onto the sensor.', 'Multiple curved elements can compensate for chromatic and geometric aberrations.', 'Align the lens elements and calibrate focus.', 'The image may stay blurry.'],
    ]),
  laptop: model('Laptop', 'The battery powers the laptop. The processor runs your apps and produces heat. In many laptops, a fan carries that heat away.',
    'Early portables used bulky circuit boards and separate controller chips.', 'Compact boards combine more functions and leave space for flat cells.', [
      ['Motherboard', 'Gives the parts of your laptop a way to talk to each other.', 'Glass fibre, resin and copper', 'When you press a key, tiny paths on this board carry the signal towards the processor.', 'Multilayer copper traces and reference planes carry high-speed signals.', 'Populate the board and connect its ports.', 'Several connected devices may fail together.'],
      ['Battery', 'Keeps the laptop running when you unplug the charger.', 'Lithium-ion pouch cells', 'Circuits on the motherboard adjust the power for each part.', 'A management circuit monitors cell voltage, temperature and charge.', 'Connect the protected battery pack.', 'The laptop may only run on external power.'],
      ['Processor', 'Follows the instructions in your apps, from typing a word to playing a video.', 'Silicon and metal interconnects', 'Draws power from the board and transfers heat to the cooler.', 'Clock speed and voltage influence switching losses and thermal load.', 'Couple the processor to the heat spreader.', 'The computer may no longer boot.'],
      ['Cooling fan', 'Pushes warm air out of the case.', 'Polymer blades and copper coils', 'Heat travels from the processor to thin metal fins. The fan blows air across them to carry the heat away.', 'Airflow increases convective heat transfer from the fins.', 'Fit the fan and check airflow.', 'Heat can build up and reduce processor speed.'],
    ]),
  engine: model('Car engine', 'Burning fuel creates hot gas that pushes the pistons down. Rods connect the pistons to a shaft that turns, much like your legs turning bicycle pedals.',
    'Many older engines mixed fuel and air in a carburettor.', 'Electronic injection meters fuel using sensor readings.', [
      ['Cylinder block', 'Houses the round passages where the pistons move up and down.', 'Cast aluminium or iron', 'Guides the pistons above the crankshaft.', 'Machined bores maintain clearance for the piston and lubricating film.', 'Cast the block and machine the cylinder bores.', 'Poor sealing can reduce compression.'],
      ['Crankshaft', 'Turns up-and-down movement into rotation.', 'Steel or cast iron', 'The rods push on points away from the centre of the shaft, making it turn.', 'Torque depends on the perpendicular distance between the force line and shaft axis.', 'Seat the crankshaft in its bearings.', 'Power cannot reach the transmission normally.'],
      ['Connecting rods', 'Link each piston to the spinning shaft.', 'Forged steel', 'Each rod tilts as the piston moves straight up and down and the shaft turns.', 'Each rod alternates between compression and tension during a cycle.', 'Join each rod to its crank journal.', 'The piston can no longer drive the shaft.'],
      ['Pistons', 'Move inside the cylinders as gas expands.', 'Aluminium alloy and steel rings', 'Push on the connecting rods.', 'Piston rings limit gas leakage while allowing a thin oil film.', 'Fit the pistons and verify free movement.', 'A cylinder can lose compression and power.'],
    ]),
  flower: model('Flower', 'The stem brings water to the flower. Petals can attract insects that carry pollen from one flower to another, helping seeds form.',
    'Early flowering lineages show varied arrangements of floral parts.', 'Many living species have specialized shapes suited to particular pollinators.', [
      ['Stem', 'Supports the bloom and carries water.', 'Cellulose and lignified tissue', 'Connects the roots and leaves to the flower.', 'Xylem conducts water along a water potential gradient.', 'The shoot develops a flowering tip.', 'The bloom may wilt when water transport stops.'],
      ['Pistil', 'Receives pollen at its tip. Seeds can develop in the wider base after fertilisation.', 'Living plant tissue', 'The sticky tip, called the stigma, catches pollen released by the stamens.', 'The style provides a path for pollen tubes toward ovules in the ovary.', 'The ovary, style and stigma develop.', 'Seed formation may be reduced.'],
      ['Stamens', 'Make pollen in small structures called anthers at their tips.', 'Filaments and pollen-bearing tissue', 'Insects or wind can carry this pollen to the part of a flower that receives it.', 'Pollen grains develop within sacs in the anther.', 'The anthers mature and begin to release pollen.', 'The flower may produce less pollen.'],
      ['Petals', 'Help attract pollinators.', 'Pigmented plant cells', 'Surround the stamens and pistil.', 'Pigments and surface microstructures affect which wavelengths are reflected.', 'The petals expand as the bud opens.', 'Some pollinators may find the flower less easily.'],
    ]),
  phone: model('Smartphone', 'When you take a picture, the camera collects light. A chip on the main board processes the picture, and the screen shows it. The battery powers each step.',
    'Earlier phones often had removable battery packs and physical keys.', 'Many modern phones integrate the display, touch layer and compact logic board.', [
      ['Logic board', 'Connects the camera, screen and other parts so they can share power and information.', 'Copper and glass fibre laminate', 'Routes power from the battery to the cameras and display.', 'Stacked boards can reduce the footprint of radio and compute circuits.', 'Populate and test the logic board.', 'The phone may stop responding.'],
      ['Battery', 'Stores the energy your phone uses between charges.', 'Lithium-ion pouch cell', 'A chip on the main board distributes power to the parts that need it.', 'Charge management limits current and monitors temperature.', 'Fit the protected cell.', 'The phone may shut down unexpectedly.'],
      ['Camera module', 'Converts incoming light into images.', 'Glass, polymer and silicon', 'Sends pixel data to the image processor.', 'A short focal length allows a compact optical path.', 'Align the camera modules.', 'One camera view may go dark.'],
      ['Display', 'Shows images and text.', 'Glass and light-emitting layers', 'Receives image data from the board.', 'In an OLED panel individual subpixels emit their own light.', 'Bond the touch layer and panel.', 'The phone may still run with a blank screen.'],
    ]),
};
