import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Accordion } from "react-bootstrap";
import GlobalAppContext, {
  defaultGlobalContext,
} from "../../src/utils/GlobalAppContext";
import SubsonicConnection from "../../src/settings/music-services/details/components/SubsonicConnection";

function mount(connected = false) {
  return render(
    <GlobalAppContext.Provider
      value={{
        ...defaultGlobalContext,
        subsonicAuth: connected
          ? {
              instance_url: "https://music.example.com",
              username: "user",
              md5_auth_token: "token",
              salt: "salt",
            }
          : undefined,
      }}
    >
      <Accordion defaultActiveKey="subsonic">
        <SubsonicConnection connected={connected} userHasEmail />
      </Accordion>
    </GlobalAppContext.Provider>
  );
}

beforeEach(() => {
  global.fetch = jest.fn();
});

test("sends the server URL and credentials, and clears the password on failure", async () => {
  (fetch as jest.Mock).mockResolvedValue({
    ok: false,
    json: async () => ({ error: "Wrong username or password." }),
  });
  mount();
  await userEvent.type(
    screen.getByLabelText("Server URL"),
    " https://music.example.com "
  );
  await userEvent.type(screen.getByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), "secret");
  await userEvent.click(
    screen.getByRole("button", { name: /^Connect to your Subsonic server/ })
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Wrong username or password."
  );
  expect(fetch).toHaveBeenCalledWith(
    "/settings/music-services/subsonic/connect/",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        host_url: "https://music.example.com",
        username: "user",
        password: "secret",
      }),
    })
  );
  expect(screen.getByLabelText("Password")).toHaveValue("");
});

test("shows the connected server without asking for the password", () => {
  mount(true);
  expect(screen.getByLabelText("Server URL")).toHaveValue(
    "https://music.example.com"
  );
  expect(screen.getByLabelText("Username")).toHaveValue("user");
  expect(screen.queryByLabelText("Password")).toBeNull();
});

test("disconnects", async () => {
  (fetch as jest.Mock).mockResolvedValue({ ok: true });
  mount(true);
  await userEvent.click(screen.getByRole("button", { name: /^Disable/ }));
  expect(fetch).toHaveBeenCalledWith(
    "/settings/music-services/subsonic/disconnect/",
    expect.objectContaining({ method: "POST" })
  );
});

test("shows a fallback message when the error response isn't JSON", async () => {
  (fetch as jest.Mock).mockResolvedValue({
    ok: false,
    json: async () => {
      throw new SyntaxError("Unexpected token <");
    },
  });
  mount();
  await userEvent.type(
    screen.getByLabelText("Server URL"),
    "https://music.example.com"
  );
  await userEvent.type(screen.getByLabelText("Username"), "user");
  await userEvent.type(screen.getByLabelText("Password"), "secret");
  await userEvent.click(
    screen.getByRole("button", { name: /^Connect to your Subsonic server/ })
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not update your Subsonic server connection."
  );
});
