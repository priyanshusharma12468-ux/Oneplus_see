// General teaching models. Nothing here is an inferred teardown of a specific device.
function model(name, flow, past, now, rows) {
  const parts = rows.map(([name, purpose, material, connection, engineering, build, failure]) =>
    ({ name, purpose, material, connection, engineering, build, failure }));
  return { name, flow, past, now, parts };
}

export const models = {
  camera: model('Camera', 'Light passes through the lens and aperture to reach the sensor.',
    'Film cameras recorded light on a chemical emulsion.', 'Digital cameras sample light with an electronic sensor.', [
      ['Image sensor', 'Turns incoming light into an electrical signal.', 'Silicon and colour filters', 'The lens focuses an image onto its surface.', 'Photodiodes accumulate charge during exposure. Readout circuits digitize each pixel.', 'Mount the sensor on the circuit board.', 'Images may show dead pixels or disappear entirely.'],
      ['Processor', 'Builds a photograph from the sensor readings.', 'Silicon and copper', 'Receives pixel values and sends the processed image to storage.', 'Demosaicing estimates missing colour channels from adjacent filtered pixels.', 'Attach and connect the image processor.', 'The camera may stop saving usable images.'],
      ['Aperture', 'Changes the size of the opening for light.', 'Coated metal blades', 'Sits within the optical path ahead of the sensor.', 'The f-number is focal length divided by entrance pupil diameter.', 'Fit overlapping blades into the iris ring.', 'Exposure and depth of field may stop responding to adjustments.'],
      ['Lens group', 'Bends light to form a focused image.', 'Coated optical glass', 'Directs light through the aperture onto the sensor.', 'Multiple curved elements can compensate for chromatic and geometric aberrations.', 'Align the lens elements and calibrate focus.', 'The image may stay blurry.'],
    ]),
  laptop: model('Laptop', 'The battery supplies the board. Heat travels from the CPU to the cooling fins.',
    'Early portables used bulky circuit boards and separate controller chips.', 'Compact boards combine more functions and leave space for flat cells.', [
      ['Motherboard', 'Connects the main electronic parts.', 'Glass fibre, resin and copper', 'Routes power and signals between the processor and other circuits.', 'Multilayer copper traces and reference planes carry high-speed signals.', 'Populate the board and connect its ports.', 'Several connected devices may fail together.'],
      ['Battery', 'Stores energy for portable use.', 'Lithium-ion pouch cells', 'Supplies power through the board’s regulators.', 'A management circuit monitors cell voltage, temperature and charge.', 'Connect the protected battery pack.', 'The laptop may only run on external power.'],
      ['Processor', 'Runs instructions for applications.', 'Silicon and metal interconnects', 'Draws power from the board and transfers heat to the cooler.', 'Clock speed and voltage influence switching losses and thermal load.', 'Couple the processor to the heat spreader.', 'The computer may no longer boot.'],
      ['Cooling fan', 'Pushes warm air out of the case.', 'Polymer blades and copper coils', 'Moves air across fins connected to the processor.', 'Airflow increases convective heat transfer from the fins.', 'Fit the fan and check airflow.', 'Heat can build up and reduce processor speed.'],
    ]),
  engine: model('Car engine', 'Expanding gas pushes the pistons. Connecting rods turn the crankshaft.',
    'Many older engines mixed fuel and air in a carburettor.', 'Electronic injection meters fuel using sensor readings.', [
      ['Cylinder block', 'Holds the cylinders in alignment.', 'Cast aluminium or iron', 'Guides the pistons above the crankshaft.', 'Machined bores maintain clearance for the piston and lubricating film.', 'Cast the block and machine the cylinder bores.', 'Poor sealing can reduce compression.'],
      ['Crankshaft', 'Turns up-and-down movement into rotation.', 'Steel or cast iron', 'Offset journals receive force from the connecting rods.', 'Torque depends on the perpendicular distance between the force line and shaft axis.', 'Seat the crankshaft in its bearings.', 'Power cannot reach the transmission normally.'],
      ['Connecting rods', 'Link each piston to the spinning shaft.', 'Forged steel', 'Pivot at the piston pin and the crank journal.', 'Each rod alternates between compression and tension during a cycle.', 'Join each rod to its crank journal.', 'The piston can no longer drive the shaft.'],
      ['Pistons', 'Move inside the cylinders as gas expands.', 'Aluminium alloy and steel rings', 'Push on the connecting rods.', 'Piston rings limit gas leakage while allowing a thin oil film.', 'Fit the pistons and verify free movement.', 'A cylinder can lose compression and power.'],
    ]),
  flower: model('Flower', 'Water moves up through the stem. Pollen can transfer from anther to stigma.',
    'Early flowering lineages show varied arrangements of floral parts.', 'Many living species have specialized shapes suited to particular pollinators.', [
      ['Stem', 'Supports the bloom and carries water.', 'Cellulose and lignified tissue', 'Connects the roots and leaves to the flower.', 'Xylem conducts water along a water potential gradient.', 'The shoot develops a flowering tip.', 'The bloom may wilt when water transport stops.'],
      ['Pistil', 'Contains the ovary and receives pollen.', 'Living plant tissue', 'Its stigma receives pollen from compatible stamens.', 'The style provides a path for pollen tubes toward ovules in the ovary.', 'The ovary, style and stigma develop.', 'Seed formation may be reduced.'],
      ['Stamens', 'Produce pollen in the anthers.', 'Filaments and pollen-bearing tissue', 'Release pollen that can reach a stigma.', 'Pollen grains develop within sacs in the anther.', 'The anthers mature and begin to release pollen.', 'The flower may produce less pollen.'],
      ['Petals', 'Help attract pollinators.', 'Pigmented plant cells', 'Surround the stamens and pistil.', 'Pigments and surface microstructures affect which wavelengths are reflected.', 'The petals expand as the bud opens.', 'Some pollinators may find the flower less easily.'],
    ]),
  phone: model('Smartphone', 'Power moves from the battery to the logic board and display.',
    'Earlier phones often had removable battery packs and physical keys.', 'Many modern phones integrate the display, touch layer and compact logic board.', [
      ['Logic board', 'Links the phone’s electronic systems.', 'Copper and glass fibre laminate', 'Routes power from the battery to the cameras and display.', 'Stacked boards can reduce the footprint of radio and compute circuits.', 'Populate and test the logic board.', 'The handset may stop responding.'],
      ['Battery', 'Stores electrical energy.', 'Lithium-ion pouch cell', 'Feeds a power controller on the board.', 'Charge management limits current and monitors temperature.', 'Fit the protected cell.', 'The phone may shut down unexpectedly.'],
      ['Camera module', 'Converts incoming light into images.', 'Glass, polymer and silicon', 'Sends pixel data to the image processor.', 'A short focal length allows a compact optical path.', 'Align the camera modules.', 'One camera view may go dark.'],
      ['Display', 'Shows images and text.', 'Glass and light-emitting layers', 'Receives image data from the board.', 'In an OLED panel individual subpixels emit their own light.', 'Bond the touch layer and panel.', 'The phone may still run with a blank screen.'],
    ]),
};
