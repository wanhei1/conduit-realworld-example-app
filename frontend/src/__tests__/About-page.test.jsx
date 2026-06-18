import { render, screen } from "@testing-library/react";
import About from "../routes/About.jsx";

describe("About page", () => {
  test("renders page title", () => {
    render(<About />);
    expect(screen.getByText("关于我们")).toBeInTheDocument();
  });
});