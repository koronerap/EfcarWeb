// What makes the vehicles drive and sound differently. The coupe is described by
// driving.json and sounds.json, the others by factors on those values.
export function tuneDriving({ engine, nitro, grip, drift, ...shared }, by) {
  return {
    ...shared,
    engine: {
      ...engine,
      maxSpeed: engine.maxSpeed * by.topSpeed,
      shiftSpeeds: engine.shiftSpeeds.map((speed) => speed * by.topSpeed),
      acceleration: engine.acceleration * by.acceleration,
      braking: engine.braking * by.braking,
      handbrakeBraking: engine.handbrakeBraking * by.braking,
    },
    nitro: { ...nitro, maxSpeed: nitro.maxSpeed * by.topSpeed, acceleration: nitro.acceleration * by.nitro },
    grip: { ...grip, turnRadius: grip.turnRadius * by.turningCircle, slowTurnRadius: grip.slowTurnRadius * by.turningCircle, corneringForce: grip.corneringForce * by.grip, yawResponse: grip.yawResponse * by.agility },
    drift: {
      ...drift,
      maxAngle: drift.maxAngle * by.driftAngle,
      steerRate: drift.steerRate * by.agility,
      yawResponse: drift.yawResponse * by.agility,
      corneringForce: drift.corneringForce * by.grip,
      speedLoss: drift.speedLoss * by.driftSpeedLoss,
    },
  };
}

export function tuneEngine(engine, { cylinders, revs, tone, volume }) {
  return {
    ...engine,
    cylinders,
    volume: engine.volume * volume,
    idleRpm: engine.idleRpm * revs,
    redlineRpm: engine.redlineRpm * revs,
    wheelspinRpm: engine.wheelspinRpm * revs,
    closedHz: engine.closedHz * tone,
    openHz: engine.openHz * tone,
    bodyHz: engine.bodyHz * tone,
  };
}
