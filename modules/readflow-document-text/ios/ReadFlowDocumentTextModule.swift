import ExpoModulesCore
import UIKit

public final class ReadFlowDocumentTextModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReadFlowDocumentText")

    View(DocumentParagraphView.self) {
      Events("onCopyRequest")

      Prop("paragraph") { (view: DocumentParagraphView, text: String) in
        view.paragraph = text
      }
      Prop("fontSize") { (view, size: Double) in
        view.fontSize = CGFloat(size)
      }
      Prop("lineHeight") { (view, height: Double) in
        view.lineHeight = CGFloat(height)
      }
      Prop("foreground") { (view, color: UIColor) in
        view.foreground = color
      }
      Prop("selectionTint") { (view, color: UIColor) in
        view.textView.tintColor = color
      }
      Prop("fullCopyTitle") { (view, title: String) in
        view.fullCopyTitle = title
      }
      Prop("selectionReset") { (view, _: Int) in
        view.dismissSelection()
      }
      OnViewDidUpdateProps { view in
        view.updateParagraph()
      }
    }
  }
}

final class DocumentParagraphView: ExpoView, UITextViewDelegate {
  let onCopyRequest = EventDispatcher()
  let textView = UITextView()
  var paragraph = ""
  var fontSize: CGFloat = 17
  var lineHeight: CGFloat = 24
  var foreground = UIColor.label
  var fullCopyTitle = "复制整段"

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    textView.delegate = self
    textView.isEditable = false
    textView.isSelectable = true
    textView.isScrollEnabled = false
    textView.backgroundColor = .clear
    textView.textContainerInset = .zero
    textView.textContainer.lineFragmentPadding = 0
    textView.contentInsetAdjustmentBehavior = .never
    addSubview(textView)
  }

  func updateParagraph() {
    let font = UIFont.systemFont(ofSize: fontSize)
    let style = NSMutableParagraphStyle()
    style.minimumLineHeight = max(font.lineHeight, lineHeight)
    let content = NSAttributedString(string: paragraph, attributes: [
      .font: font, .foregroundColor: foreground, .paragraphStyle: style
    ])
    guard !content.isEqual(to: textView.attributedText) else { return }
    textView.attributedText = content
    setNeedsLayout()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    let width = bounds.width
    guard width > 0 else { return }
    let size = textView.sizeThatFits(CGSize(width: width, height: CGFloat.greatestFiniteMagnitude))
    let height = ceil(size.height)
    textView.frame = CGRect(x: 0, y: 0, width: width, height: height)
    // 只把实际段高交给 Expo，宽度继续由页面布局决定。
    if height > 0 && abs(bounds.height - height) > 0.5 {
      setViewSize(CGSize(width: CGFloat.nan, height: height))
    }
  }

  func dismissSelection() {
    guard textView.isFirstResponder || textView.selectedRange.length > 0 else { return }
    textView.selectedRange = NSRange(location: 0, length: 0)
    textView.resignFirstResponder()
  }

  func textView(
    _ textView: UITextView,
    editMenuForTextIn range: NSRange,
    suggestedActions: [UIMenuElement]
  ) -> UIMenu? {
    copyMenu(for: [range])
  }

  @available(iOS 26.0, *)
  func textView(
    _ textView: UITextView,
    editMenuForTextInRanges ranges: [NSValue],
    suggestedActions: [UIMenuElement]
  ) -> UIMenu? {
    copyMenu(for: ranges.map { $0.rangeValue })
  }

  private func copyMenu(for ranges: [NSRange]) -> UIMenu? {
    let fullText = paragraph
    let selected = ranges.compactMap { range -> String? in
      guard range.length > 0, let slice = Range(range, in: fullText) else { return nil }
      return String(fullText[slice])
    }.joined(separator: "\n")
    guard !selected.isEmpty else { return nil }

    func action(_ title: String, text: String, icon: String) -> UIAction {
      UIAction(title: title, image: UIImage(systemName: icon)) { [weak self] _ in
        guard let self, self.paragraph == fullText else { return }
        self.onCopyRequest(["text": text])
        self.dismissSelection()
      }
    }
    var actions = [action("复制", text: selected, icon: "doc.on.doc")]
    if selected != fullText {
      actions.append(action(fullCopyTitle, text: fullText, icon: "text.alignleft"))
    }
    return UIMenu(children: actions)
  }
}
