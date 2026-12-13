/** The shared SearchField forwards blur to its input, which is what flushes the draft. */
import React from "react";
import { act, render } from "@testing-library/react-native";

import { SearchField } from "./primitives";

// fireEvent walks up to the SearchField element itself and would call the prop
// without the input ever being wired, so the host input's own handler is called.
it("wires onBlur onto the input itself, and tolerates it being omitted", () => {
  const onBlur = jest.fn();
  const ui = render(<SearchField label="School" value="" onChangeText={() => {}} onBlur={onBlur} />);
  const input = ui.getByLabelText("School");
  expect(typeof input.props.onBlur).toBe("function");
  act(() => { input.props.onBlur(); });
  expect(onBlur).toHaveBeenCalledTimes(1);
  const bare = render(<SearchField label="Programme" value="" onChangeText={() => {}} />);
  expect(bare.getByLabelText("Programme").props.onBlur).toBeUndefined();
});
