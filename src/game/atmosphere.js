// Turns the car's drift mood into weather levels, each from 0 to 1.
import { approach, clamp } from './math.js';

export function createWeather() {
  return { storm: 0, rain: 0, wet: 0 };
}

export function updateWeather(weather, mood, { rain, wet }, dt) {
  weather.storm = mood * mood * (3 - 2 * mood);
  weather.rain = clamp((mood - rain.startsAt) / (1 - rain.startsAt), 0, 1);
  // The ground soaks quickly and stays wet for a while after the rain.
  const seconds = weather.rain > weather.wet ? wet.soakSeconds : wet.drySeconds;
  weather.wet = approach(weather.wet, weather.rain, dt / seconds);
}
