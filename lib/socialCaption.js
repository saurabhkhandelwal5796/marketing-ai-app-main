export function composeSocialCaption(post) {
  const base = String(post?.content || "").trim();
  const tags = Array.isArray(post?.hashtags)
    ? post.hashtags
        .map((t) => String(t || "").trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("#") ? t : `#${t}`))
    : [];
  if (!tags.length) return base;
  const lower = base.toLowerCase();
  const missingTags = tags.filter((tag) => !lower.includes(tag.toLowerCase()));
  if (!missingTags.length) return base;
  return `${base}\n\n${missingTags.join(" ")}`.trim();
}
