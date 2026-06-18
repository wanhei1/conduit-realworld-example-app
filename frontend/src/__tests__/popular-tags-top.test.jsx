import { render, screen } from "@testing-library/react";
import TagButton from "../components/PopularTags/TagButton.jsx";

vi.mock("../context/FeedContext", () => ({
  useFeedContext: () => ({ changeTab: vi.fn() }),
}));

describe("popular tags display", () => {
  test("renders TOP for the first five tags", () => {
    render(<TagButton tagsList={["one", "two", "three", "four", "five", "six"]} />);

    expect(screen.getAllByText("TOP")).toHaveLength(5);
    expect(screen.getByText("six")).toBeInTheDocument();
  });
});