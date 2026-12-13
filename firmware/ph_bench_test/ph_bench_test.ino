/*
 * AquaTrace — pH bench test v2 (PH-4502C, median-of-6 filter, GPIO4)
 *
 * Port of the reference recipe: sample 10, sort, drop 2 lowest + 2 highest,
 * average the middle 6. Voltage follows the reference math, adjusted for
 * this build's front end:
 *
 *   pH board PO --[15k]--+--[10k]-- GND
 *                       |
 *                      GPIO4        (0.40x divider -> max ~2.0 V at pin)
 *
 * PH_CAL_OFFSET is the reference's 21.34+1.5 magic number — WRONG for this
 * board until your trimmer session sets it. Procedure: probe in pH 6.86
 * buffer, adjust trimmer until raw V reads your target, then adjust
 * PH_CAL_OFFSET here until the printed pH matches 6.86. Then pH 4.00 buffer
 * gives you the slope (reference: -5.70 per volt at the pin).
 *
 * Output every 1 s:
 *   [PH] V=0.998 raw=2472  ->  pH 7.02
 */

const int PH_PIN = 4; // S3 ADC2_CH3 — bench only (Wi-Fi off); final firmware moves to ADC1

// Set after trimmer + buffer calibration. Reference values shown as starting point.
float PH_CAL_OFFSET = 21.34;
float PH_SLOPE_PER_VOLT = -5.70;

int buffer_arr[10];

void setup() {
  Serial.begin(115200);
  delay(2000);
  Serial.println("\n=== AquaTrace pH bench test v2 (GPIO4, median filter) ===");
  Serial.println("Probe in pH 6.86 buffer, trim board pot until V is stable,");
  Serial.println("then set PH_CAL_OFFSET so pH prints 6.86.\n");
  analogReadResolution(12);
}

void loop() {
  for (int i = 0; i < 10; i++) {
    buffer_arr[i] = analogRead(PH_PIN);
    delay(30);
  }

  for (int i = 0; i < 9; i++) {
    for (int j = i + 1; j < 10; j++) {
      if (buffer_arr[i] > buffer_arr[j]) {
        int t = buffer_arr[i];
        buffer_arr[i] = buffer_arr[j];
        buffer_arr[j] = t;
      }
    }
  }

  long sum = 0;
  for (int i = 2; i < 8; i++) sum += buffer_arr[i];
  float avgRaw = sum / 6.0;
  float volt = avgRaw * (3.3 / 4095.0);

  float ph = PH_SLOPE_PER_VOLT * volt + PH_CAL_OFFSET;

  Serial.print("[PH] V=");
  Serial.print(volt, 3);
  Serial.print(" raw=");
  Serial.print((int)avgRaw);
  Serial.print("  ->  pH ");
  Serial.println(ph, 2);

  delay(1000);
}
