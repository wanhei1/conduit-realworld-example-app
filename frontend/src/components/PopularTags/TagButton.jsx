import { useFeedContext } from "../../context/FeedContext";

function TagButton({ tagsList }) {
  const { changeTab } = useFeedContext();

  const handleClick = (e) => {
    changeTab(e, "tag");
  };

  return tagsList.slice(0, 50).map((name, index) => (
    <button className="tag-pill tag-default" key={name} onClick={handleClick}>
      {name}
      {index < 5 && <span className="badge">TOP</span>}
    </button>
  ));
}

export default TagButton;
