import {
  Box,
  Button,
  Chip,
  ChipProps,
  CircularProgress,
  Link,
  Paper,
  SxProps,
  Theme,
  Typography,
} from "@mui/material";
import MapIcon from "@mui/icons-material/Map";
import { Fragment, useContext } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AppContext from "../context/AppContext";
import useLanguage from "../hooks/useTranslation";
import useNotices, { Notice } from "../hooks/useNotices";

const NoticePage = () => {
  const { t } = useTranslation();
  const { notices, status } = useNotices();

  return (
    <Paper sx={paperSx} square elevation={0}>
      {status === "error" && (
        <Typography role="alert" sx={messageSx}>
          {t("未能更新交通消息")}
        </Typography>
      )}
      {status === "loading" && notices.length === 0 && (
        <CircularProgress sx={messageSx} aria-label={t("載入交通消息中")} />
      )}
      {status === "ready" && notices.length === 0 && (
        <Typography sx={messageSx}>{t("暫時沒有交通消息")}</Typography>
      )}
      {notices.map((notice, i) => (
        <Fragment key={notice.incidentNo || notice.id}>
          {(i === 0 || notice.date !== notices[i - 1].date) && (
            <Typography variant="body2" sx={{ alignSelf: "flex-end" }}>
              {notice.date.slice(0, 16).replace("T", " ")}
            </Typography>
          )}
          <NoticeItem notice={notice} />
        </Fragment>
      ))}
    </Paper>
  );
};

export default NoticePage;

const NoticeItem = ({ notice }: { notice: Notice }) => {
  const { t } = useTranslation();
  const language = useLanguage();
  const { openUrl } = useContext(AppContext);
  const { latitude, longitude, status } = notice;

  const near = notice.nearLandmark[language];
  const between = notice.betweenLandmark[language];
  const fields = [
    { label: t("地點"), value: notice.location[language] },
    { label: t("行車方向"), value: notice.direction[language] },
    { label: t("地區"), value: notice.district[language] },
    near && between
      ? { label: t("位置"), value: t("landmark-between", { near, between }) }
      : { label: t("附近地標"), value: near || between },
  ].filter(({ value }) => value);

  return (
    <Paper
      elevation={5}
      sx={noticeContainerSx}
      style={status === "CLOSED" ? { opacity: 0.75 } : undefined}
    >
      <Box display="flex" alignItems="flex-start" gap={1}>
        <Box flex={1}>
          <Typography variant="h6" component="h2">
            {notice.heading[language]}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {notice.detail[language]}
          </Typography>
        </Box>
        <Chip
          size="small"
          color={STATUS_COLOR[status]}
          label={notice.statusLabel[language] || status}
        />
      </Box>
      {fields.length > 0 && (
        <Box>
          {fields.map(({ label, value }) => (
            <Typography key={label} variant="body2">
              <b>{label}</b>
              {language === "zh" ? "：" : ": "}
              {value}
            </Typography>
          ))}
        </Box>
      )}
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ ...props }) => <Typography variant="body1" {...props} />,
          a: ({ ...props }) => <Link sx={linkSx} target="_blank" {...props} />,
        }}
      >
        {toMarkdown(notice.content[language], t("特別交通消息網頁"))}
      </ReactMarkdown>
      {latitude !== undefined && longitude !== undefined && (
        <Button
          size="small"
          color="inherit"
          startIcon={<MapIcon />}
          sx={{ alignSelf: "flex-start" }}
          onClick={() =>
            openUrl(`https://www.google.com/maps/?q=${latitude},${longitude}`)
          }
        >
          {t("在地圖查看")}
        </Button>
      )}
    </Paper>
  );
};

const STATUS_COLOR: Record<Notice["status"], ChipProps["color"]> = {
  NEW: "error",
  UPDATED: "warning",
  CLOSED: "default",
};

// URLs are linked explicitly as they may be followed by Chinese characters
// without a space, which would be treated as a part of the URL by remark-gfm
const toMarkdown = (content: string, specialNewsLabel: string) =>
  content
    .replace(/\s*\n\s*/g, "\n\n")
    .replace(/(?:https?:\/\/|www\.)[\w\-./?=&%#~:+]*[\w/]/g, (url) => {
      const href = url.startsWith("www.") ? `https://${url}` : url;
      const label = /\/special_news\/spnews\.htm$/.test(url)
        ? specialNewsLabel
        : url.replace(/_/g, "\\_");
      return `[${label}](${href})`;
    });

const paperSx: SxProps<Theme> = {
  display: "flex",
  flexDirection: "column",
  overflow: "auto",
  width: "100%",
  flex: 1,
  textAlign: "left",
  p: 1,
  gap: 2,
  bgcolor: "unset",
};

const messageSx: SxProps<Theme> = {
  alignSelf: "center",
  my: 2,
};

const noticeContainerSx: SxProps<Theme> = {
  p: 2,
  display: "flex",
  flexDirection: "column",
  gap: 2,
  wordBreak: "break-word",
};

const linkSx: SxProps<Theme> = {
  color: (t) =>
    t.palette.mode === "dark" ? t.palette.primary.main : t.palette.primary.dark,
};
