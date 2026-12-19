// "Những thông tin cần lưu ý" — nội dung tĩnh (chuyển từ user/tour-details.html)
export default function TourNotes() {
  return (
    <>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Giá tour bao gồm
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Xe tham quan theo chương trình.
              </li>
              <li>
                Vé máy bay / tàu / xe khứ hồi theo chương trình (nếu có).
              </li>
              <li>
                Hành lý ký gửi và xách tay theo quy định của hãng vận chuyển.
              </li>
              <li>
                Khách sạn theo tiêu chuẩn 2 – 3 khách/phòng.
              </li>
              <li>
                Ăn theo chương trình, thực đơn món Việt.
              </li>
              <li>
                Vé tham quan theo chương trình.
              </li>
              <li>
                Hướng dẫn viên tiếng Việt suốt tuyến.
              </li>
              <li>
                Bảo hiểm du lịch tối đa 120.000.000 VND/vụ.
              </li>
              <li>
                Nón VietTrip, nước suối, khăn lạnh, VAT.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Giá tour không bao gồm
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Chi phí cá nhân, giặt ủi, đổi vé, nâng hạng, hành lý quá cước, phụ thu phòng đơn…
              </li>
              <li>
                Tham quan ngoài chương trình.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Lưu ý giá trẻ em
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Dưới 2 tuổi: miễn phí dịch vụ (bố mẹ tự lo chi phí phát sinh).
              </li>
              <li>
                Từ 2 đến 4 tuổi: tính giá trẻ nhỏ theo từng ngày khởi hành, không có giường riêng. 02 người lớn kèm 01 trẻ nhỏ; trẻ thứ 2 tính như trẻ em và phụ thu 01 suất giường đơn.
              </li>
              <li>
                Từ 5 đến 11 tuổi: tính giá trẻ em theo từng ngày khởi hành, không có giường riêng. 02 người lớn kèm 01 trẻ em; trẻ thứ 2 tính phụ thu 01 suất giường đơn.
              </li>
              <li>
                Từ 12 tuổi trở lên: tính như người lớn.
              </li>
              <li>
                Vé máy bay, tàu hỏa, phương tiện vận chuyển công cộng mua vé theo quy định của các đơn vị vận chuyển.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Điều kiện thanh toán
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Khi đăng ký đặt cọc 50% số tiền tour.
              </li>
              <li>
                Số tiền còn lại thanh toán hết trước ngày khởi hành 7 – 10 ngày (áp dụng tour ngày thường), trước ngày khởi hành 20 – 25 ngày (áp dụng tour Lễ Tết).
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Điều kiện đăng ký
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Khi đăng ký vui lòng cung cấp giấy tờ tùy thân tất cả người đi: Căn cước công dân / Hộ chiếu (Passport) / Giấy khai sinh (trẻ em dưới 14 tuổi). Khi đăng ký trực tuyến trên website VietTrip, vui lòng nhập tên chính xác theo thứ tự: Họ / tên lót / tên để xuất vé. Quý khách cung cấp tên theo giấy tờ tùy thân nào thì khi đi tour mang theo giấy tờ tùy thân đó.
              </li>
              <li>
                <b>
                  Khách quốc tịch Việt Nam:
                </b>
                {' '}trẻ em dưới 14 tuổi mang theo Giấy khai sinh bản chính / Hộ chiếu bản chính còn giá trị sử dụng. Trẻ em từ 14 tuổi trở lên và người lớn mang theo Căn cước công dân / Hộ chiếu bản chính còn giá trị sử dụng. Trẻ em trên 14 tuổi bắt buộc có Căn cước công dân / Hộ chiếu để làm thủ tục lên máy bay, hoặc Giấy xác nhận nhân thân theo mẫu quy định (chỉ có giá trị trong 30 ngày kể từ ngày xác nhận).
              </li>
              <li>
                <b>
                  Khách quốc tịch nước ngoài hoặc Việt kiều:
                </b>
                {' '}mang theo hộ chiếu bản chính (Passport) hoặc thẻ xanh kèm thị thực nhập cảnh (visa dán vào hộ chiếu, tờ rời hoặc cuốn miễn thị thực); các giấy tờ này phải có dấu nhập cảnh Việt Nam và còn giá trị sử dụng khi đi tour.
              </li>
              <li>
                <b>
                  Thông tin tập trung:
                </b>
                {' '}tại sân bay / điểm hẹn trước giờ khởi hành 2 tiếng (ngày thường), trước 3 tiếng (Lễ, Tết).
              </li>
              <li>
                <b>
                  Hành lý:
                </b>
                {' '}xách tay dưới 7kg/khách, kích thước không quá 56cm x 36cm x 23cm, chất lỏng không quá 100ml. Ký gửi 20kg/khách, kích thước không quá 119cm x 119cm x 81cm. Các vật phẩm không được chấp nhận theo quy định hàng không không được mang theo.
              </li>
              <li>
                Trường hợp Quý khách cung cấp tên sai hoặc đến trễ giờ bay, vui lòng thanh toán phí đổi vé hoặc mua vé mới theo quy định của hãng hàng không (nếu chuyến bay còn chỗ).
              </li>
              <li>
                Vé máy bay khuyến mãi (Vietnam Airlines, Jetstar, Vietjet…) không hoàn, không đổi; hủy hoặc sai tên mất 100%. Không bay chặng đi thì chặng về tự động bị hủy.
              </li>
              <li>
                Giá vé, chuyến bay, giờ bay phụ thuộc hãng hàng không nên có thể thay đổi mà không báo trước. Tùy tình hình thực tế, chương trình có thể linh động đổi thứ tự điểm tham quan cho phù hợp giờ bay và thời tiết. VietTrip không chịu trách nhiệm bảo đảm các điểm tham quan khi xảy ra: thiên tai (bão lụt, hạn hán, động đất…); sự cố an ninh (khủng bố, biểu tình); sự cố hàng không (trục trặc kỹ thuật, an ninh, dời, hủy, hoãn chuyến bay). Khi đó VietTrip sẽ xem xét hoàn trả chi phí không tham quan trong điều kiện có thể (sau khi trừ các dịch vụ đã thực hiện) và không bồi thường thêm chi phí nào khác.
              </li>
              <li>
                Sau khi làm thủ tục và nhận thẻ lên máy bay, Quý khách vui lòng giữ cẩn thận và lên máy bay đúng giờ. VietTrip không chịu trách nhiệm khi khách làm mất thẻ lên máy bay hoặc không lên máy bay đúng giờ quy định.
              </li>
              <li>
                Giờ nhận phòng và trả phòng theo quy định khách sạn: nhận sau 14:00 và trả trước 12:00.
              </li>
              <li>
                Phòng khách sạn / resort có thể không gần nhau, không cùng tầng, loại phòng một giường đôi hoặc hai giường đơn không theo yêu cầu, tùy tình hình thực tế.
              </li>
              <li>
                Nhóm 03 khách: VietTrip bố trí 01 phòng gồm 01 giường lớn 1m6 và 01 giường phụ di động 0,8 – 1,2m (extrabed). Nếu muốn ở riêng, vui lòng đóng thêm phụ thu phòng đơn.
              </li>
              <li>
                Muốn nâng hạng phòng, vui lòng liên hệ nhân viên phụ trách tuyến và thanh toán chi phí phát sinh theo hạng phòng (nếu có).
              </li>
              <li>
                Với chương trình biển đảo, Quý khách không khỏe, có tiền sử bệnh hoặc có chất kích thích (rượu, bia…) không nên tắm và lặn biển để đảm bảo an toàn.
              </li>
              <li>
                <b>
                  Sức khỏe:
                </b>
                {' '}khách nữ từ 55 tuổi và khách nam từ 60 tuổi nên có người thân dưới 55 tuổi (đủ sức khỏe) đi cùng; khách từ 70 tuổi bắt buộc có người thân dưới 55 tuổi đi cùng; hạn chế nhận khách từ 80 tuổi (không có chế độ bảo hiểm). Khách mang thai vui lòng báo khi đăng ký, có ý kiến bác sĩ trước khi đi, mang theo sổ khám thai và giấy tờ theo quy định hãng hàng không; từ tuần thai thứ 28 mang theo giấy khám thai trong vòng 7 ngày. Quý khách cam kết đủ sức khỏe tham gia chương trình và tự chịu chi phí phát sinh liên quan đến rủi ro sức khỏe (lưu trú, vận chuyển, khám chữa bệnh…), trừ các chi phí thuộc hạng mục bảo hiểm.
              </li>
              <li>
                Cần xuất hóa đơn, vui lòng cung cấp thông tin ngay khi đăng ký hoặc trước khi thanh toán hết; không nhận xuất hóa đơn sau khi tour đã khởi hành.
              </li>
              <li>
                Quý khách vui lòng đọc kỹ chương trình, giá tour, các khoản bao gồm và không bao gồm, điều kiện hủy tour. Tùy thời điểm đăng ký, giá tour có thể thay đổi. Trường hợp người khác đăng ký hộ, Quý khách vui lòng tìm hiểu kỹ chương trình từ người đăng ký.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Lưu ý về chuyển hoặc hủy tour
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Sau khi đóng tiền, nếu Quý khách muốn chuyển / hủy tour vui lòng mang Vé du lịch, Biên nhận và giấy tờ tùy thân (của khách thanh toán) đến văn phòng VietTrip để làm thủ tục theo quy định, hoặc liên hệ nhân viên tư vấn VietTrip để được hướng dẫn.
              </li>
              <li>
                Thời gian hủy chuyến du lịch được tính theo ngày làm việc từ thứ 2 đến thứ 6, không tính thứ 7, Chủ nhật và các ngày nghỉ Lễ, Tết.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Các điều kiện hủy tour đối với ngày thường
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Được chuyển sang các tuyến du lịch khác trước ngày khởi hành 20 ngày: không mất chi phí.
              </li>
              <li>
                Hủy hoặc chuyển sang chuyến du lịch khác từ 15 – 19 ngày trước ngày khởi hành: chi phí hủy tour 50% tiền cọc tour.
              </li>
              <li>
                Hủy hoặc chuyển sang chuyến du lịch khác từ 12 – 14 ngày trước ngày khởi hành: chi phí hủy tour 100% tiền cọc tour.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 08 – 11 ngày trước ngày khởi hành: chi phí hủy tour 50% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 05 – 07 ngày trước ngày khởi hành: chi phí hủy tour 70% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 02 – 04 ngày trước ngày khởi hành: chi phí hủy tour 90% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 1 ngày trước ngày khởi hành: chi phí hủy tour 100% trên giá tour du lịch.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Các điều kiện hủy tour đối với ngày lễ, Tết
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <ul>
              <li>
                Được chuyển sang các tuyến du lịch khác trước ngày khởi hành 30 ngày: không mất chi phí.
              </li>
              <li>
                Hủy hoặc chuyển sang chuyến du lịch khác từ 25 – 29 ngày trước ngày khởi hành: chi phí hủy tour 50% tiền cọc tour.
              </li>
              <li>
                Hủy hoặc chuyển sang chuyến du lịch khác từ 20 – 24 ngày trước ngày khởi hành: chi phí hủy tour 100% tiền cọc tour.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 17 – 19 ngày trước ngày khởi hành: chi phí hủy tour 50% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 08 – 16 ngày trước ngày khởi hành: chi phí hủy tour 70% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 02 – 07 ngày trước ngày khởi hành: chi phí hủy tour 90% trên giá tour du lịch.
              </li>
              <li>
                Hủy chuyến du lịch trong vòng 1 ngày trước ngày khởi hành: chi phí hủy tour 100% trên giá tour du lịch.
              </li>
            </ul>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Trường hợp bất khả kháng
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <p className="mb-0">
              Nếu chương trình du lịch bị hủy bỏ hoặc thay đổi bởi một trong hai bên vì lý do bất khả kháng (hỏa hoạn, thời tiết, tai nạn, thiên tai, chiến tranh, dịch bệnh, hoãn, dời, hủy chuyến hoặc thay đổi khác của các phương tiện vận chuyển công cộng hoặc các sự kiện bất khả kháng khác theo quy định pháp luật…), VietTrip không chịu nghĩa vụ bồi hoàn các tổn thất đã xảy ra và không chịu trách nhiệm pháp lý nào. Tuy nhiên mỗi bên có trách nhiệm cố gắng tối đa giúp đỡ bên bị thiệt hại nhằm giảm thiểu tổn thất. Thời gian hoàn tiền dịch vụ do hủy tour vì lý do bất khả kháng hoàn tất trong vòng 60 – 90 ngày, tùy điều kiện của các đối tác cung ứng dịch vụ.
            </p>
          </div>
        </div>
        <div className="td-day">
          <button type="button" className="td-day-head" aria-expanded="false">
            <b>
              Liên hệ
            </b>
            <i className="bi bi-chevron-down"></i>
          </button>
          <div className="td-day-body">
            <p className="mb-1">
              Mọi thắc mắc về chương trình tour, vui lòng liên hệ VietTrip:
            </p>
            <ul>
              <li>
                <b>
                  Hotline:
                </b>
                {' '}
                <a href="tel:+84123456789">
                  +84 123 456 789
                </a>
              </li>
              <li>
                <b>
                  Email:
                </b>
                {' '}
                <a href="mailto:lienhe@viettrip.vn">
                  lienhe@viettrip.vn
                </a>
              </li>
              <li>
                <b>
                  Văn phòng:
                </b>
                {' '}Số 123 Đường Cầu Diễn, Phú Diễn, Bắc Từ Liêm, Hà Nội
              </li>
            </ul>
            <p className="mb-0">
              Xem thêm{' '}
              <a href="terms.html" target="_blank" rel="noopener">
                Điều khoản dịch vụ
              </a>
              .
            </p>
          </div>
        </div>
    </>
  );
}
