import { render, screen } from "@testing-library/react";
import Help from "../routes/Help.jsx";

describe("Help page", () => {
  test("renders page title", () => {
    render(<Help />);
    expect(screen.getByText("帮助中心")).toBeInTheDocument();
  });
});